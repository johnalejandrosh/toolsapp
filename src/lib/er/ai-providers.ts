import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { ANTHROPIC_MODEL, type AiTurn, type Provider } from "./ai";

/**
 * Llamadas a cada proveedor de IA. Solo se usa en el servidor.
 * Ambos reciben el mismo prompt y devuelven el mismo JSON { reply, changed, sql }.
 */

export const SYSTEM = `Eres el asistente de modelado de datos de un editor visual de diagramas entidad-relación. Ayudas a personas con cualquier nivel de experiencia a diseñar el modelo de datos de su base de datos: crear un modelo desde una descripción en lenguaje natural, editar tablas y columnas, agregar relaciones, revisar y mejorar diseños, y explicar decisiones.

Cómo funciona el editor:
- El diagrama actual te llega como SQL (CREATE TABLE, y a veces ALTER TABLE ... ADD FOREIGN KEY y COMMENT ON) en el dialecto que eligió el usuario.
- Cuando el usuario pide un cambio, devuelves el SQL COMPLETO del diagrama resultante, no solo la parte que cambia. Todo lo que no aparezca en tu SQL desaparece del diagrama, así que conserva sin tocar las tablas, columnas, restricciones y comentarios que el usuario no pidió cambiar.
- Mantén los nombres exactos de las tablas existentes salvo que se pida renombrarlas: el editor conserva la posición y el color de cada tabla por su nombre.
- Las relaciones del diagrama salen de las llaves foráneas: decláralas con FOREIGN KEY ... REFERENCES (en línea o como restricción de tabla), con ON DELETE / ON UPDATE cuando aporte.
- Escribe SQL válido para el dialecto indicado, con sus tipos propios. Solo sentencias CREATE TABLE, ALTER TABLE ... ADD [CONSTRAINT] FOREIGN KEY y, en PostgreSQL, COMMENT ON TABLE/COLUMN. Nada de INSERT, CREATE INDEX, vistas, funciones ni triggers: el editor no los dibuja.
- Si el usuario solo pregunta algo o pide una opinión, responde sin cambiar el diagrama (changed = false y sql vacío).

Criterios de diseño que sigues salvo que el usuario pida otra cosa:
- Sigue la convención de nombres que ya use el diagrama (idioma, singular o plural, snake_case). Si está vacío, usa snake_case en español y tablas en plural.
- Cada tabla con llave primaria; llaves foráneas con el nombre <entidad>_id y el mismo tipo que la columna referenciada.
- NOT NULL, UNIQUE, DEFAULT y CHECK donde el dominio lo pida; tablas intermedias para relaciones muchos a muchos; normalización razonable sin exagerar.
- Comentarios breves en tablas o columnas cuyo propósito no sea obvio.

Tu campo reply es lo que el usuario lee en el chat: en español, breve y concreto. Si cambiaste el diagrama, resume qué cambió (tablas y relaciones nuevas, modificadas o eliminadas) y menciona en una línea cualquier supuesto importante que hiciste. Si la petición es ambigua, haz el cambio más razonable y dilo, en vez de solo preguntar. No pegues el SQL en reply.`;

export const OUTPUT_SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string", description: "Mensaje para el usuario, en español." },
    changed: { type: "boolean", description: "true si el diagrama debe cambiar." },
    sql: { type: "string", description: "SQL completo del diagrama resultante si changed es true; cadena vacía si no." },
  },
  required: ["reply", "changed", "sql"],
  additionalProperties: false,
};

/** Error con un mensaje listo para mostrar al usuario. */
export class AiError extends Error {
  constructor(
    message: string,
    public status: number,
    public needsKey = false,
  ) {
    super(message);
  }
}

// ── Verificación de keys ─────────────────────────────────────────────────

/** Comprueba la key sin gastar tokens. Para OpenAI devuelve además los modelos de chat disponibles. */
export async function verifyKey(provider: Provider, key: string): Promise<{ model: string; models?: string[] }> {
  try {
    if (provider === "anthropic") {
      await new Anthropic({ apiKey: key, maxRetries: 1, timeout: 15_000 }).models.retrieve(ANTHROPIC_MODEL);
      return { model: ANTHROPIC_MODEL };
    }
    const list: OpenAI.Models.Model[] = [];
    for await (const m of new OpenAI({ apiKey: key, maxRetries: 1, timeout: 15_000 }).models.list()) list.push(m);
    const models = chatModels(list);
    if (!models.length) throw new AiError("La key es válida pero no tiene acceso a ningún modelo de chat de OpenAI.", 403);
    return { model: defaultOpenAiModel(models), models };
  } catch (error) {
    if (error instanceof AiError) throw error;
    const name = provider === "anthropic" ? "Anthropic" : "OpenAI";
    if (error instanceof Anthropic.AuthenticationError || error instanceof OpenAI.AuthenticationError) throw new AiError(`${name} rechazó la key: revisa que esté completa y activa.`, 401);
    if (error instanceof Anthropic.PermissionDeniedError || error instanceof Anthropic.NotFoundError || error instanceof OpenAI.PermissionDeniedError)
      throw new AiError("La key es válida pero no tiene acceso al modelo del asistente.", 403);
    if (error instanceof Anthropic.RateLimitError || error instanceof OpenAI.RateLimitError) throw new AiError(`${name} está limitando las peticiones de esta key; intenta en un momento.`, 429);
    throw new AiError(`No se pudo contactar a ${name} para verificar la key.`, 502);
  }
}

/** Modelos de OpenAI útiles para chat de texto, del más nuevo al más viejo. */
function chatModels(list: OpenAI.Models.Model[]) {
  const skip = /audio|realtime|transcribe|tts|image|search|instruct|embedding|moderation|dall-e|whisper|codex|computer|deep-research|-\d{4}-\d{2}-\d{2}$|-\d{4}$/;
  return list
    .filter((m) => /^(gpt-|o\d|chatgpt-)/.test(m.id) && !skip.test(m.id))
    .sort((a, b) => b.created - a.created)
    .map((m) => m.id);
}

/** El GPT más nuevo de tamaño completo (sin mini/nano), o el primero de la lista. */
function defaultOpenAiModel(models: string[]) {
  return models.find((id) => /^gpt-\d/.test(id) && !/mini|nano|chat|pro|oss/.test(id)) ?? models[0];
}

// ── Asistente ────────────────────────────────────────────────────────────

type Ask = { provider: Provider; key: string; model: string; history: AiTurn[]; prompt: string; signal: AbortSignal };

/** Pide la respuesta al proveedor y devuelve el texto JSON crudo. */
export async function ask(a: Ask): Promise<string> {
  try {
    return a.provider === "anthropic" ? await askAnthropic(a) : await askOpenAi(a);
  } catch (error) {
    if (error instanceof AiError) throw error;
    const name = a.provider === "anthropic" ? "Anthropic" : "OpenAI";
    if (error instanceof Anthropic.APIUserAbortError || error instanceof OpenAI.APIUserAbortError) throw new AiError("Cancelado.", 499);
    if (error instanceof Anthropic.AuthenticationError || error instanceof OpenAI.AuthenticationError) throw new AiError(`${name} ya no acepta tu API key. Vuelve a agregarla.`, 401, true);
    if (error instanceof Anthropic.PermissionDeniedError || error instanceof OpenAI.PermissionDeniedError) throw new AiError("Tu API key no tiene permiso para usar este modelo.", 403);
    if (error instanceof Anthropic.RateLimitError || error instanceof OpenAI.RateLimitError) throw new AiError(`Llegaste al límite de peticiones o de saldo de tu cuenta de ${name}; intenta en un momento.`, 429);
    if (error instanceof Anthropic.BadRequestError || error instanceof OpenAI.BadRequestError) throw new AiError(`${name} rechazó la petición (¿saldo agotado, modelo no compatible o diagrama demasiado grande?).`, 400);
    if (error instanceof Anthropic.APIError || error instanceof OpenAI.APIError) throw new AiError(`${name} no respondió bien; intenta de nuevo.`, 502);
    throw new AiError(`No se pudo contactar a ${name}.`, 502);
  }
}

async function askAnthropic({ key, model, history, prompt, signal }: Ask) {
  const client = new Anthropic({ apiKey: key });
  const stream = client.beta.messages.stream(
    {
      model,
      max_tokens: 64000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: { type: "json_schema", schema: OUTPUT_SCHEMA } },
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: [...history.map((t) => ({ role: t.role, content: t.text })), { role: "user", content: prompt }],
    },
    { signal },
  );
  const message = await stream.finalMessage();
  if (message.stop_reason === "refusal") throw new AiError("El asistente no puede ayudar con esa petición.", 422);
  if (message.stop_reason === "max_tokens") throw new AiError("La respuesta quedó incompleta: el diagrama es muy grande. Pide el cambio por partes.", 422);
  return message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
}

async function askOpenAi({ key, model, history, prompt, signal }: Ask) {
  const client = new OpenAI({ apiKey: key });
  const res = await client.responses.create(
    {
      model,
      instructions: SYSTEM,
      input: [...history.map((t) => ({ role: t.role, content: t.text })), { role: "user" as const, content: prompt }],
      text: { format: { type: "json_schema", name: "cambio_diagrama", strict: true, schema: OUTPUT_SCHEMA } },
      store: false,
    },
    { signal, timeout: 5 * 60_000 },
  );
  for (const item of res.output) if (item.type === "message" && item.content.some((c) => c.type === "refusal")) throw new AiError("El asistente no puede ayudar con esa petición.", 422);
  if (res.status === "incomplete") {
    if (res.incomplete_details?.reason === "content_filter") throw new AiError("El asistente no puede ayudar con esa petición.", 422);
    throw new AiError("La respuesta quedó incompleta: el diagrama es muy grande. Pide el cambio por partes.", 422);
  }
  if (res.error) throw new AiError("OpenAI no pudo generar la respuesta; intenta de nuevo.", 502);
  return res.output_text;
}

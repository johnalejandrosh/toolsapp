import Anthropic from "@anthropic-ai/sdk";
import { NextResponse, type NextRequest } from "next/server";
import { AI_LIMITS, ER_AI_MODEL, type AiRequest, type AiResponse } from "@/lib/er/ai";
import { getKey, SESSION_COOKIE } from "@/lib/er/ai-keys";
import { DIALECTS } from "@/lib/er/model";

/**
 * Asistente de IA del diagrama ER.
 *
 *   POST { turns, sql, dialect } → { ok, reply, changed, sql }
 *
 * El diagrama viaja como SQL: el editor ya sabe leerlo (parseSql) y escribirlo
 * (toSql), así la IA puede crear, renombrar o borrar cualquier cosa devolviendo el
 * SQL completo, y el editor lo aplica conservando posiciones y colores.
 * Usa la API key que el propio usuario dejó en la memoria del servidor.
 */

export const maxDuration = 300;

const SYSTEM = `Eres el asistente de modelado de datos de un editor visual de diagramas entidad-relación. Ayudas a personas con cualquier nivel de experiencia a diseñar el modelo de datos de su base de datos: crear un modelo desde una descripción en lenguaje natural, editar tablas y columnas, agregar relaciones, revisar y mejorar diseños, y explicar decisiones.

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

const OUTPUT_SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string", description: "Mensaje para el usuario, en español." },
    changed: { type: "boolean", description: "true si el diagrama debe cambiar." },
    sql: { type: "string", description: "SQL completo del diagrama resultante si changed es true; cadena vacía si no." },
  },
  required: ["reply", "changed", "sql"],
  additionalProperties: false,
} as const;

const fail = (error: string, status: number, extra: Partial<Extract<AiResponse, { ok: false }>> = {}) =>
  NextResponse.json({ ok: false, error, ...extra } satisfies AiResponse, { status });

export async function POST(request: NextRequest) {
  const apiKey = getKey(request.cookies.get(SESSION_COOKIE)?.value);
  if (!apiKey) return fail("Agrega tu API key de Anthropic para usar el asistente.", 401, { needsKey: true });

  let body: AiRequest;
  try {
    body = (await request.json()) as AiRequest;
  } catch {
    return fail("Petición inválida.", 400);
  }
  const dialect = DIALECTS.find((d) => d.id === body?.dialect);
  const turns = Array.isArray(body?.turns) ? body.turns.filter((t) => (t?.role === "user" || t?.role === "assistant") && typeof t.text === "string" && t.text.trim()) : [];
  const last = turns.at(-1);
  if (!dialect || typeof body.sql !== "string" || last?.role !== "user") return fail("Petición inválida.", 400);
  if (last.text.length > AI_LIMITS.message) return fail(`El mensaje es muy largo (máximo ${AI_LIMITS.message} caracteres).`, 413);
  if (body.sql.length > AI_LIMITS.sql) return fail("El diagrama es demasiado grande para el asistente.", 413);

  // Historial reciente; debe empezar por un turno del usuario
  let history = turns.slice(0, -1).slice(-AI_LIMITS.turns);
  while (history[0]?.role === "assistant") history = history.slice(1);

  const current = body.sql.trim() ? body.sql : "-- El diagrama está vacío.";
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...history.map((t) => ({ role: t.role, content: t.text.slice(0, AI_LIMITS.message * 2) })),
    {
      role: "user",
      content: `Dialecto: ${dialect.label}\n\nDiagrama actual:\n<diagrama>\n${current}\n</diagrama>\n\nPetición del usuario:\n${last.text}`,
    },
  ];

  const client = new Anthropic({ apiKey });
  let message: Anthropic.Beta.BetaMessage;
  try {
    const stream = client.beta.messages.stream(
      {
        model: ER_AI_MODEL,
        max_tokens: 64000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        output_config: { effort: "medium", format: { type: "json_schema", schema: OUTPUT_SCHEMA } },
        system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
        messages,
      },
      { signal: request.signal },
    );
    message = await stream.finalMessage();
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) return fail("Anthropic ya no acepta tu API key. Vuelve a agregarla.", 401, { needsKey: true });
    if (error instanceof Anthropic.PermissionDeniedError) return fail("Tu API key no tiene permiso para usar este modelo.", 403);
    if (error instanceof Anthropic.RateLimitError) return fail("Llegaste al límite de peticiones de tu cuenta de Anthropic; intenta en un momento.", 429);
    if (error instanceof Anthropic.BadRequestError) return fail("Anthropic rechazó la petición (¿saldo agotado o diagrama demasiado grande?).", 400);
    if (error instanceof Anthropic.APIUserAbortError) return fail("Cancelado.", 499);
    if (error instanceof Anthropic.APIError) return fail("Anthropic no respondió bien; intenta de nuevo.", 502);
    return fail("No se pudo contactar a Anthropic.", 502);
  }

  if (message.stop_reason === "refusal") return fail("El asistente no puede ayudar con esa petición.", 422);
  if (message.stop_reason === "max_tokens") return fail("La respuesta quedó incompleta: el diagrama es muy grande. Pide el cambio por partes.", 422);

  const text = message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  let out: { reply?: unknown; changed?: unknown; sql?: unknown };
  try {
    out = JSON.parse(text);
  } catch {
    return fail("El asistente devolvió una respuesta que no pude leer; intenta de nuevo.", 502);
  }
  if (typeof out.reply !== "string" || typeof out.changed !== "boolean" || typeof out.sql !== "string") {
    return fail("El asistente devolvió una respuesta incompleta; intenta de nuevo.", 502);
  }
  const changed = out.changed && !!out.sql.trim();
  return NextResponse.json({ ok: true, reply: out.reply, changed, sql: changed ? out.sql : "" } satisfies AiResponse);
}

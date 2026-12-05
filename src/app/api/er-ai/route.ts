import { NextResponse, type NextRequest } from "next/server";
import { AI_LIMITS, type AiRequest, type AiResponse } from "@/lib/er/ai";
import { getSession, SESSION_COOKIE } from "@/lib/er/ai-keys";
import { ask, AiError } from "@/lib/er/ai-providers";
import { DIALECTS } from "@/lib/er/model";

/**
 * Asistente de IA del diagrama ER (Claude u OpenAI, según la key activa).
 *
 *   POST { turns, sql, dialect } → { ok, reply, changed, sql }
 *
 * El diagrama viaja como SQL: el editor ya sabe leerlo (parseSql) y escribirlo
 * (toSql), así la IA puede crear, renombrar o borrar cualquier cosa devolviendo el
 * SQL completo, y el editor lo aplica conservando posiciones y colores.
 * Usa la API key que el propio usuario dejó en la memoria del servidor.
 */

export const maxDuration = 300;

const fail = (error: string, status: number, needsKey = false) =>
  NextResponse.json({ ok: false, error, ...(needsKey ? { needsKey } : {}) } satisfies AiResponse, { status });

export async function POST(request: NextRequest) {
  const session = getSession(request.cookies.get(SESSION_COOKIE)?.value);
  const provider = session?.active;
  const entry = provider ? session.keys[provider] : undefined;
  if (!provider || !entry) return fail("Agrega tu API key de Claude u OpenAI para usar el asistente.", 401, true);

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
  history = history.map((t) => ({ role: t.role, text: t.text.slice(0, AI_LIMITS.message * 2) }));

  const current = body.sql.trim() ? body.sql : "-- El diagrama está vacío.";
  const prompt = `Dialecto: ${dialect.label}\n\nDiagrama actual:\n<diagrama>\n${current}\n</diagrama>\n\nPetición del usuario:\n${last.text}`;

  let text: string;
  try {
    text = await ask({ provider, key: entry.key, model: entry.model, history, prompt, signal: request.signal });
  } catch (error) {
    const e = error instanceof AiError ? error : new AiError("Error inesperado del asistente.", 500);
    return fail(e.message, e.status, e.needsKey);
  }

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

import Anthropic from "@anthropic-ai/sdk";
import { NextResponse, type NextRequest } from "next/server";
import { forgetKey, getKey, IDLE_MS, keyHint, newSessionId, saveKey, SESSION_COOKIE } from "@/lib/er/ai-keys";
import { ER_AI_MODEL } from "@/lib/er/ai";

/**
 * API key del asistente de IA del diagrama ER.
 *
 *   GET    → { configured: boolean, hint?: "…abcd" }
 *   POST   { apiKey } → la verifica con Anthropic y la guarda en la memoria del servidor
 *   DELETE → la olvida
 *
 * La key nunca vuelve al navegador: solo una cookie httpOnly con un id de sesión.
 */

const cookieOpts = {
  httpOnly: true,
  sameSite: "strict" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/api/er-ai",
  maxAge: IDLE_MS / 1000,
};

export async function GET(request: NextRequest) {
  const key = getKey(request.cookies.get(SESSION_COOKIE)?.value);
  return NextResponse.json(key ? { configured: true, hint: keyHint(key) } : { configured: false }, { headers: { "cache-control": "no-store" } });
}

export async function POST(request: NextRequest) {
  let apiKey = "";
  try {
    const body = (await request.json()) as { apiKey?: unknown };
    apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
  } catch {}
  if (!/^sk-ant-[\w-]{20,300}$/.test(apiKey)) {
    return NextResponse.json({ error: "Eso no parece una API key de Anthropic (empieza por sk-ant-)." }, { status: 400 });
  }

  // Se comprueba antes de guardarla: consultar un modelo no gasta tokens
  try {
    await new Anthropic({ apiKey, maxRetries: 1, timeout: 15_000 }).models.retrieve(ER_AI_MODEL);
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) return NextResponse.json({ error: "Anthropic rechazó la key: revisa que esté completa y activa." }, { status: 401 });
    if (error instanceof Anthropic.PermissionDeniedError || error instanceof Anthropic.NotFoundError)
      return NextResponse.json({ error: "La key es válida pero no tiene acceso al modelo del asistente." }, { status: 403 });
    if (error instanceof Anthropic.RateLimitError) return NextResponse.json({ error: "Anthropic está limitando las peticiones de esta key; intenta en un momento." }, { status: 429 });
    return NextResponse.json({ error: "No se pudo contactar a Anthropic para verificar la key." }, { status: 502 });
  }

  // Siempre un id nuevo: una sesión anterior no se reutiliza
  forgetKey(request.cookies.get(SESSION_COOKIE)?.value);
  const sessionId = newSessionId();
  saveKey(sessionId, apiKey);
  const res = NextResponse.json({ configured: true, hint: keyHint(apiKey) });
  res.cookies.set(SESSION_COOKIE, sessionId, cookieOpts);
  return res;
}

export async function DELETE(request: NextRequest) {
  forgetKey(request.cookies.get(SESSION_COOKIE)?.value);
  const res = NextResponse.json({ configured: false });
  res.cookies.set(SESSION_COOKIE, "", { ...cookieOpts, maxAge: 0 });
  return res;
}

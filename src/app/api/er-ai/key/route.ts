import { NextResponse, type NextRequest } from "next/server";
import { PROVIDERS, type KeyStatus, type Provider } from "@/lib/er/ai";
import { forgetKey, getSession, IDLE_MS, saveKey, SESSION_COOKIE, status } from "@/lib/er/ai-keys";
import { AiError, verifyKey } from "@/lib/er/ai-providers";

/**
 * API keys del asistente de IA del diagrama ER (Anthropic u OpenAI).
 *
 *   GET    → KeyStatus
 *   POST   { provider, apiKey } → la verifica con el proveedor, la guarda en la memoria del servidor y la deja activa
 *   PATCH  { active?, model? } → cambia el proveedor activo o el modelo de OpenAI
 *   DELETE ?provider=openai → olvida esa key (sin parámetro: todas)
 *
 * Las keys nunca vuelven al navegador: solo una cookie httpOnly con un id de sesión.
 */

const cookieOpts = {
  httpOnly: true,
  sameSite: "strict" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/api/er-ai",
  maxAge: IDLE_MS / 1000,
};

const isProvider = (v: unknown): v is Provider => PROVIDERS.some((p) => p.id === v);
const json = (s: KeyStatus) => NextResponse.json(s, { headers: { "cache-control": "no-store" } });
const sid = (r: NextRequest) => r.cookies.get(SESSION_COOKIE)?.value;

export async function GET(request: NextRequest) {
  return json(status(getSession(sid(request))));
}

export async function POST(request: NextRequest) {
  let provider: unknown;
  let apiKey = "";
  try {
    const body = (await request.json()) as { provider?: unknown; apiKey?: unknown };
    provider = body.provider;
    apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
  } catch {}
  if (!isProvider(provider)) return NextResponse.json({ error: "Proveedor inválido." }, { status: 400 });
  const shapeOk = provider === "anthropic" ? /^sk-ant-[\w-]{20,300}$/.test(apiKey) : /^sk-[\w-]{20,400}$/.test(apiKey) && !apiKey.startsWith("sk-ant-");
  if (!shapeOk) {
    const msg = provider === "anthropic" ? "Eso no parece una API key de Anthropic (empieza por sk-ant-)." : "Eso no parece una API key de OpenAI (empieza por sk-).";
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  let verified: { model: string; models?: string[] };
  try {
    verified = await verifyKey(provider, apiKey);
  } catch (error) {
    const e = error instanceof AiError ? error : new AiError("No se pudo verificar la key.", 502);
    return NextResponse.json({ error: e.message }, { status: e.status });
  }

  const id = saveKey(sid(request), provider, { key: apiKey, ...verified });
  const res = json(status(getSession(id)));
  res.cookies.set(SESSION_COOKIE, id, cookieOpts);
  return res;
}

export async function PATCH(request: NextRequest) {
  const s = getSession(sid(request));
  if (!s) return NextResponse.json({ error: "No hay keys guardadas." }, { status: 401 });
  let body: { active?: unknown; model?: unknown } = {};
  try {
    body = await request.json();
  } catch {}
  if (body.active !== undefined) {
    if (!isProvider(body.active) || !s.keys[body.active]) return NextResponse.json({ error: "No hay key guardada para ese proveedor." }, { status: 400 });
    s.active = body.active;
  }
  if (body.model !== undefined) {
    const entry = s.keys.openai;
    if (typeof body.model !== "string" || !entry?.models?.includes(body.model)) return NextResponse.json({ error: "Modelo no disponible." }, { status: 400 });
    entry.model = body.model;
  }
  return json(status(s));
}

export async function DELETE(request: NextRequest) {
  const p = request.nextUrl.searchParams.get("provider");
  const id = sid(request);
  const alive = forgetKey(id, isProvider(p) ? p : null);
  const res = json(status(alive ? getSession(id) : null));
  if (!alive) res.cookies.set(SESSION_COOKIE, "", { ...cookieOpts, maxAge: 0 });
  return res;
}

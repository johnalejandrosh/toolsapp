import { randomBytes } from "node:crypto";
import type { KeyStatus, Provider } from "./ai";

/**
 * API keys (Anthropic u OpenAI) que cada usuario pega en el diagrama ER.
 *
 * Viven SOLO en la memoria de este proceso del servidor: no se escriben en disco,
 * ni en variables de entorno, ni se devuelven nunca al navegador. El navegador
 * solo guarda una cookie httpOnly con un id de sesión aleatorio que apunta aquí.
 * Al reiniciar el servidor (o tras un rato sin uso) las keys se pierden y el
 * usuario las vuelve a pegar.
 */

export const SESSION_COOKIE = "er_ai_session";
/** Tiempo sin uso tras el que se olvida la sesión con sus keys. */
export const IDLE_MS = 8 * 60 * 60 * 1000;

export type ProviderKey = { key: string; model: string; models?: string[] };
type Session = { keys: Partial<Record<Provider, ProviderKey>>; active: Provider | null; lastUsed: number };

// En globalThis para que la recarga en caliente de `next dev` no borre el mapa
const g = globalThis as typeof globalThis & { __erAiSessions?: Map<string, Session> };
const store = (g.__erAiSessions ??= new Map<string, Session>());

function sweep(now = Date.now()) {
  for (const [id, s] of store) if (now - s.lastUsed > IDLE_MS) store.delete(id);
}

export function newSessionId() {
  return randomBytes(32).toString("base64url");
}

/** La sesión vigente, o null si no existe o caducó. Cada lectura renueva el plazo. */
export function getSession(id: string | undefined): Session | null {
  if (!id) return null;
  const s = store.get(id);
  if (!s) return null;
  const now = Date.now();
  if (now - s.lastUsed > IDLE_MS) {
    store.delete(id);
    return null;
  }
  s.lastUsed = now;
  return s;
}

/** Guarda la key de un proveedor y lo deja activo; devuelve el id de sesión (nuevo si no había). */
export function saveKey(id: string | undefined, provider: Provider, entry: ProviderKey): string {
  sweep();
  let s = getSession(id);
  if (!s || !id) {
    id = newSessionId();
    s = { keys: {}, active: null, lastUsed: Date.now() };
    store.set(id, s);
  }
  s.keys[provider] = entry;
  s.active = provider;
  return id;
}

/** Quita la key de un proveedor; si no queda ninguna se borra la sesión. Devuelve si la sesión sigue viva. */
export function forgetKey(id: string | undefined, provider: Provider | null): boolean {
  const s = getSession(id);
  if (!s || !id) return false;
  if (provider) delete s.keys[provider];
  else s.keys = {};
  if (s.active && !s.keys[s.active]) s.active = (Object.keys(s.keys)[0] as Provider | undefined) ?? null;
  if (!s.active) {
    store.delete(id);
    return false;
  }
  return true;
}

/** Últimos 4 caracteres, para mostrar qué key está activa sin revelarla. */
export const keyHint = (key: string) => `…${key.slice(-4)}`;

export function status(s: Session | null): KeyStatus {
  if (!s) return { active: null, providers: {} };
  const providers: KeyStatus["providers"] = {};
  for (const [p, e] of Object.entries(s.keys) as [Provider, ProviderKey][]) providers[p] = { hint: keyHint(e.key), model: e.model, models: e.models };
  return { active: s.active, providers };
}

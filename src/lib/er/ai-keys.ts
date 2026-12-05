import { randomBytes } from "node:crypto";

/**
 * API keys de Anthropic que cada usuario pega en el diagrama ER.
 *
 * Viven SOLO en la memoria de este proceso del servidor: no se escriben en disco,
 * ni en variables de entorno, ni se devuelven nunca al navegador. El navegador
 * solo guarda una cookie httpOnly con un id de sesión aleatorio que apunta aquí.
 * Al reiniciar el servidor (o tras un rato sin uso) la key se pierde y el usuario
 * la vuelve a pegar.
 */

export const SESSION_COOKIE = "er_ai_session";
/** Tiempo sin uso tras el que se olvida la key. */
export const IDLE_MS = 8 * 60 * 60 * 1000;

type Entry = { key: string; lastUsed: number };

// En globalThis para que la recarga en caliente de `next dev` no borre el mapa
const g = globalThis as typeof globalThis & { __erAiKeys?: Map<string, Entry> };
const store = (g.__erAiKeys ??= new Map<string, Entry>());

function sweep(now = Date.now()) {
  for (const [id, e] of store) if (now - e.lastUsed > IDLE_MS) store.delete(id);
}

export function newSessionId() {
  return randomBytes(32).toString("base64url");
}

export function saveKey(sessionId: string, key: string) {
  sweep();
  store.set(sessionId, { key, lastUsed: Date.now() });
}

export function getKey(sessionId: string | undefined): string | null {
  if (!sessionId) return null;
  const e = store.get(sessionId);
  if (!e) return null;
  const now = Date.now();
  if (now - e.lastUsed > IDLE_MS) {
    store.delete(sessionId);
    return null;
  }
  e.lastUsed = now;
  return e.key;
}

export function forgetKey(sessionId: string | undefined) {
  if (sessionId) store.delete(sessionId);
}

/** Últimos 4 caracteres, para mostrar qué key está activa sin revelarla. */
export const keyHint = (key: string) => `…${key.slice(-4)}`;

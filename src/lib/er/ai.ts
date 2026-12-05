import type { Dialect } from "./model";

/** Tipos compartidos entre el panel de IA del diagrama y sus rutas del servidor. */

export type Provider = "anthropic" | "openai";

export const PROVIDERS: { id: Provider; label: string; short: string; placeholder: string; console: string }[] = [
  { id: "anthropic", label: "Claude (Anthropic)", short: "Claude", placeholder: "sk-ant-…", console: "console.anthropic.com → API Keys" },
  { id: "openai", label: "OpenAI", short: "OpenAI", placeholder: "sk-…", console: "platform.openai.com → API keys" },
];

export const ANTHROPIC_MODEL = "claude-opus-5-5";

/** Estado de las keys de esta sesión (nunca incluye las keys, solo sus últimos caracteres). */
export type KeyStatus = {
  active: Provider | null;
  providers: Partial<Record<Provider, { hint: string; model: string; models?: string[] }>>;
};

export type AiTurn = { role: "user" | "assistant"; text: string };

export type AiRequest = {
  /** Conversación hasta ahora; el último turno es el del usuario. */
  turns: AiTurn[];
  /** El diagrama actual expresado como SQL en el dialecto elegido. */
  sql: string;
  dialect: Dialect;
};

export type AiResponse =
  | { ok: true; reply: string; changed: boolean; sql: string }
  | { ok: false; error: string; needsKey?: boolean };

export const AI_LIMITS = { turns: 20, message: 4000, sql: 200_000 } as const;

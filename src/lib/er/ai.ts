import type { Dialect } from "./model";

/** Tipos compartidos entre el panel de IA del diagrama y su ruta del servidor. */

export const ER_AI_MODEL = "claude-opus-5-5";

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

"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icons";
import { AI_LIMITS, type AiRequest, type AiResponse, type AiTurn } from "@/lib/er/ai";
import type { Dialect } from "@/lib/er/model";

/**
 * Chat con la IA para crear y editar el diagrama. La API key la pone el usuario
 * y queda solo en la memoria del servidor (ver /api/er-ai/key).
 */

export type AiMessage = AiTurn & { id: number; changed?: boolean; error?: boolean };

type KeyState = { status: "loading" } | { status: "missing" } | { status: "ready"; hint: string };

const IDEAS_EMPTY = [
  "Crea el modelo de una tienda online con clientes, productos, pedidos y pagos",
  "Diseña la base de datos de una clínica: pacientes, médicos, citas e historias clínicas",
  "Modelo para un colegio: estudiantes, cursos, matrículas y notas",
];
const IDEAS_EDIT = [
  "Revisa mi modelo y corrige problemas de diseño",
  "Agrega created_at y updated_at a todas las tablas",
  "Agrega las relaciones que falten",
  "Explícame cómo se relacionan las tablas",
];

let seq = 0;

export function AiPanel({
  messages,
  setMessages,
  getSql,
  dialect,
  hasTables,
  onApply,
  onUndo,
  onClose,
}: {
  messages: AiMessage[];
  setMessages: (fn: (m: AiMessage[]) => AiMessage[]) => void;
  getSql: () => string;
  dialect: Dialect;
  hasTables: boolean;
  /** Aplica el SQL devuelto; false si no se pudo. */
  onApply: (sql: string) => boolean;
  onUndo: () => void;
  onClose: () => void;
}) {
  const [key, setKey] = useState<KeyState>({ status: "loading" });
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    fetch("/api/er-ai/key", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { configured: boolean; hint?: string }) => setKey(d.configured ? { status: "ready", hint: d.hint ?? "" } : { status: "missing" }))
      .catch(() => setKey({ status: "missing" }));
    return () => abort.current?.abort();
  }, []);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  useEffect(() => {
    if (key.status === "ready") inputRef.current?.focus();
  }, [key.status]);

  const push = (m: Omit<AiMessage, "id">) => setMessages((list) => [...list, { ...m, id: ++seq }]);

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || busy || key.status !== "ready") return;
    if (q.length > AI_LIMITS.message) return push({ role: "assistant", text: `El mensaje es muy largo (máximo ${AI_LIMITS.message} caracteres).`, error: true });
    setDraft("");
    const turns: AiTurn[] = [...messages.filter((m) => !m.error).map(({ role, text }) => ({ role, text })), { role: "user", text: q }];
    push({ role: "user", text: q });
    setBusy(true);
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      const res = await fetch("/api/er-ai", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ turns, sql: getSql(), dialect } satisfies AiRequest),
        signal: ctrl.signal,
      });
      const data = (await res.json()) as AiResponse;
      if (!data.ok) {
        if (data.needsKey) setKey({ status: "missing" });
        push({ role: "assistant", text: data.error, error: true });
      } else if (data.changed) {
        const ok = onApply(data.sql);
        push(ok ? { role: "assistant", text: data.reply, changed: true } : { role: "assistant", text: "La IA propuso un cambio pero no pude convertirlo en diagrama. Intenta pedirlo de otra forma.", error: true });
      } else push({ role: "assistant", text: data.reply });
    } catch {
      if (!ctrl.signal.aborted) push({ role: "assistant", text: "No se pudo contactar al servidor.", error: true });
    } finally {
      setBusy(false);
      abort.current = null;
    }
  };

  const lastChange = [...messages].reverse().find((m) => m.changed)?.id;
  const ideas = hasTables ? IDEAS_EDIT : IDEAS_EMPTY;

  return (
    <aside
      className="absolute top-3 right-3 bottom-3 z-20 flex w-[min(360px,calc(100%-24px))] animate-drop flex-col overflow-hidden rounded-2xl border border-[var(--win-line)] bg-ctp-base/95 shadow-2xl backdrop-blur-xl"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") onClose();
      }}
    >
      <header className="flex h-11 shrink-0 items-center gap-2 border-b border-[var(--win-line)] px-3">
        <span className="grid size-6 place-items-center rounded-lg bg-accent/12 text-accent">
          <Icon name="sparkle" className="size-3.5" />
        </span>
        <p className="flex-1 text-[13px] font-semibold">Asistente IA</p>
        {key.status === "ready" && messages.length > 0 && (
          <button type="button" onClick={() => setMessages(() => [])} disabled={busy} title="Nueva conversación" className="rounded-md px-1.5 py-1 text-[11.5px] text-ctp-overlay1 hover:bg-fg/[0.06] hover:text-ctp-text disabled:opacity-40">
            Nueva
          </button>
        )}
        <button type="button" onClick={onClose} aria-label="Cerrar asistente" className="grid size-7 place-items-center rounded-lg text-ctp-overlay1 hover:bg-fg/[0.06] hover:text-ctp-text">
          <Icon name="x" className="size-4" />
        </button>
      </header>

      {key.status === "loading" && <div className="flex-1" />}
      {key.status === "missing" && <KeyForm onSaved={(hint) => setKey({ status: "ready", hint })} />}
      {key.status === "ready" && (
        <>
          <div ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
            {!messages.length && (
              <div className="animate-fade">
                <p className="text-[12.5px] leading-relaxed text-ctp-subtext1">
                  {hasTables ? "Pídeme cambios en tu diagrama o una revisión del diseño." : "Describe tu proyecto y armo el modelo de datos por ti."} Cada cambio se puede deshacer con ⌘Z.
                </p>
                <div className="mt-3 grid gap-1.5">
                  {ideas.map((t) => (
                    <button key={t} type="button" onClick={() => send(t)} className="rounded-xl bg-fg/[0.05] px-3 py-2 text-left text-[12px] leading-snug text-ctp-text transition hover:bg-fg/[0.09] active:scale-[0.99]">
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m) => (
              <Bubble key={m.id} m={m} canUndo={m.id === lastChange && !busy} onUndo={onUndo} />
            ))}
            {busy && (
              <div className="flex items-center gap-2 text-[12px] text-ctp-overlay1">
                <span className="flex gap-1">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="size-1.5 animate-pulse rounded-full bg-accent" style={{ animationDelay: `${i * 160}ms` }} />
                  ))}
                </span>
                Pensando el modelo…
              </div>
            )}
          </div>

          <form
            className="shrink-0 border-t border-[var(--win-line)] p-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              send(draft);
            }}
          >
            <div className="flex items-end gap-1.5 rounded-xl border border-fg/[0.1] bg-ctp-mantle p-1.5 focus-within:border-accent">
              <textarea
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    send(draft);
                  }
                }}
                rows={2}
                maxLength={AI_LIMITS.message}
                placeholder={hasTables ? "Ej.: agrega una tabla de proveedores" : "Ej.: una app de reservas de hotel"}
                className="max-h-40 min-h-9 flex-1 resize-none bg-transparent px-1.5 py-1 text-[12.5px] leading-snug outline-none placeholder:text-ctp-overlay0"
              />
              {busy ? (
                <button type="button" onClick={() => abort.current?.abort()} title="Detener" aria-label="Detener" className="grid size-8 shrink-0 place-items-center rounded-lg bg-fg/[0.08] text-ctp-text hover:bg-fg/[0.12]">
                  <span className="size-2.5 rounded-sm bg-current" />
                </button>
              ) : (
                <button type="submit" disabled={!draft.trim()} title="Enviar (Enter)" aria-label="Enviar" className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-white transition hover:brightness-110 active:scale-95 disabled:opacity-35">
                  <Icon name="chevron" className="size-4 -rotate-90" />
                </button>
              )}
            </div>
            <KeyFooter hint={key.hint} onForget={() => setKey({ status: "missing" })} />
          </form>
        </>
      )}
    </aside>
  );
}

function Bubble({ m, canUndo, onUndo }: { m: AiMessage; canUndo: boolean; onUndo: () => void }) {
  if (m.role === "user")
    return (
      <div className="ml-8 animate-fade rounded-2xl rounded-br-md bg-accent px-3 py-2 text-[12.5px] leading-snug whitespace-pre-wrap text-white">{m.text}</div>
    );
  return (
    <div className="mr-4 animate-fade">
      <div className={`rounded-2xl rounded-bl-md px-3 py-2 text-[12.5px] leading-relaxed whitespace-pre-wrap ${m.error ? "bg-[#e5484d]/10 text-[#e5484d]" : "bg-fg/[0.05] text-ctp-text"}`}>{m.text}</div>
      {m.changed && (
        <div className="mt-1 flex items-center gap-2 pl-1 text-[11px] text-ctp-overlay1">
          <span className="inline-flex items-center gap-1 text-accent">
            <Icon name="check" className="size-3" />
            Diagrama actualizado
          </span>
          {canUndo && (
            <button type="button" onClick={onUndo} className="inline-flex items-center gap-1 rounded-md px-1 hover:bg-fg/[0.06] hover:text-ctp-text">
              <Icon name="undo" className="size-3" />
              Deshacer
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function KeyForm({ onSaved }: { onSaved: (hint: string) => void }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!value.trim() || saving) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/er-ai/key", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ apiKey: value }) });
      const data = (await res.json()) as { configured?: boolean; hint?: string; error?: string };
      if (res.ok && data.configured) {
        setValue("");
        onSaved(data.hint ?? "");
      } else setError(data.error ?? "No se pudo guardar la key.");
    } catch {
      setError("No se pudo contactar al servidor.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="flex-1 animate-fade overflow-y-auto p-4"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="grid size-11 place-items-center rounded-2xl bg-accent/10 text-accent">
        <Icon name="key" className="size-5" />
      </div>
      <h3 className="mt-3 text-[14px] font-semibold tracking-tight">Conecta tu API key de Anthropic</h3>
      <p className="mt-1 text-[12px] leading-relaxed text-ctp-subtext1">El asistente usa Claude con tu propia key. Créala en console.anthropic.com → API Keys.</p>
      <input
        type="password"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="sk-ant-…"
        autoComplete="off"
        spellCheck={false}
        autoFocus
        className="mt-3 h-9 w-full rounded-lg border border-fg/[0.1] bg-ctp-mantle px-2.5 font-mono text-[12px] outline-none placeholder:text-ctp-overlay0 focus:border-accent"
      />
      {error && <p className="mt-2 text-[11.5px] leading-snug text-[#e5484d]">{error}</p>}
      <button type="submit" disabled={!value.trim() || saving} className="mt-3 h-9 w-full rounded-lg bg-accent text-[12.5px] font-semibold text-white transition hover:brightness-110 active:scale-[0.98] disabled:opacity-40">
        {saving ? "Verificando…" : "Guardar y empezar"}
      </button>
      <div className="mt-4 flex gap-2 rounded-xl bg-fg/[0.04] p-2.5 text-[11.5px] leading-snug text-ctp-overlay1">
        <Icon name="lock" className="mt-0.5 size-3.5 shrink-0" />
        <p>La key queda solo en la memoria del servidor mientras la uses. No se guarda en archivos, variables de entorno ni en este navegador, y nunca vuelve a mostrarse. Si el servidor se reinicia o pasan 8 horas sin usarla, tendrás que pegarla de nuevo.</p>
      </div>
    </form>
  );
}

function KeyFooter({ hint, onForget }: { hint: string; onForget: () => void }) {
  const forget = async () => {
    try {
      await fetch("/api/er-ai/key", { method: "DELETE" });
    } catch {}
    onForget();
  };
  return (
    <div className="mt-1.5 flex items-center gap-1.5 px-1 text-[10.5px] text-ctp-overlay0">
      <Icon name="lock" className="size-3" />
      <span className="flex-1 truncate">
        Key {hint} en memoria del servidor · Enter envía, Shift+Enter salto de línea
      </span>
      <button type="button" onClick={forget} className="shrink-0 rounded px-1 hover:bg-fg/[0.06] hover:text-ctp-text">
        Quitar key
      </button>
    </div>
  );
}

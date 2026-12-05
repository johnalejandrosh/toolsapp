"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { C } from "@/components/er/learning/svg";
import { Icon, type IconName } from "@/components/ui/icons";

export { Btn, C, Chips, Note } from "@/components/er/learning/svg";

/**
 * Kit de animación de la app de microservicios.
 *
 * Las escenas se escriben como guiones asíncronos:
 *   await f.send("cliente", "gateway");   // un paquete viaja y se espera su llegada
 *   f.fire("broker", "pagos");             // viaja sin esperar
 *   await f.sleep(400);
 * Al cambiar de opción o de lección, `stop()` cancela todo lo pendiente.
 */

export const CANCEL = Symbol("cancel");
const isCancel = (e: unknown) => e === CANCEL;

export type Pt = { x: number; y: number };
export type SendOpts = { color?: string; label?: string; ms?: number; bend?: number; r?: number; from?: number; until?: number };
export type Pkt = { id: number; kind: "dot" | "ring"; a: string; b: string; t: number; color: string; label?: string; bend: number; r: number; from: number; until: number };

type Live = Omit<Pkt, "t"> & { start: number; dur: number; resolve: () => void; reject: (e: unknown) => void };
type Wait = { h: ReturnType<typeof setTimeout>; reject: (e: unknown) => void };

export class Flow {
  private live = new Map<number, Live>();
  private waits = new Set<Wait>();
  private seq = 0;
  private had = false;
  speed = 1;
  constructor(private emit: (p: Pkt[]) => void) {}

  /** Un paquete viaja de `a` a `b`; la promesa se cumple al llegar. */
  send(a: string, b: string, o: SendOpts = {}): Promise<void> {
    return new Promise((resolve, reject) => {
      const id = ++this.seq;
      this.live.set(id, {
        id,
        kind: "dot",
        a,
        b,
        color: o.color ?? C.accent,
        label: o.label,
        bend: o.bend ?? 0,
        r: o.r ?? 5,
        from: o.from ?? 0,
        until: o.until ?? 1,
        start: performance.now(),
        dur: (o.ms ?? 850) / this.speed,
        resolve,
        reject,
      });
    });
  }

  /** Igual que send, sin esperar (y sin errores si se cancela). */
  fire(a: string, b: string, o?: SendOpts) {
    this.send(a, b, o).catch(() => {});
  }

  /** Onda expansiva sobre un nodo. */
  ping(at: string, color: string = C.accent) {
    const id = ++this.seq;
    this.live.set(id, { id, kind: "ring", a: at, b: at, color, bend: 0, r: 0, from: 0, until: 1, start: performance.now(), dur: 650 / this.speed, resolve: () => {}, reject: () => {} });
  }

  sleep(ms: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const w: Wait = {
        h: setTimeout(() => {
          this.waits.delete(w);
          resolve();
        }, ms / this.speed),
        reject,
      };
      this.waits.add(w);
    });
  }

  tick(now: number) {
    if (!this.live.size && !this.had) return;
    const out: Pkt[] = [];
    for (const [id, l] of this.live) {
      const t = (now - l.start) / l.dur;
      if (t >= 1) {
        this.live.delete(id);
        l.resolve();
      } else out.push({ id, kind: l.kind, a: l.a, b: l.b, t, color: l.color, label: l.label, bend: l.bend, r: l.r, from: l.from, until: l.until });
    }
    this.had = out.length > 0;
    this.emit(out);
  }

  stop() {
    for (const l of this.live.values()) l.reject(CANCEL);
    this.live.clear();
    for (const w of this.waits) {
      clearTimeout(w.h);
      w.reject(CANCEL);
    }
    this.waits.clear();
    this.had = false;
    this.emit([]);
  }
}

export const SpeedCtx = createContext(1);

export function useFlow() {
  const [pkts, setPkts] = useState<Pkt[]>([]);
  const [flow] = useState(() => new Flow(setPkts));
  const speed = useContext(SpeedCtx);
  useEffect(() => {
    flow.speed = speed;
  }, [flow, speed]);
  useEffect(() => {
    let h = requestAnimationFrame(function tick(now) {
      flow.tick(now);
      h = requestAnimationFrame(tick);
    });
    return () => {
      cancelAnimationFrame(h);
      flow.stop();
    };
  }, [flow]);
  return [flow, pkts] as const;
}

/**
 * Repite un guion mientras `key` no sea null. Cambiar `key` reinicia la escena;
 * cada vuelta usa la versión más reciente del guion (lee el estado actual).
 */
export function useLoop(flow: Flow, key: string | null, script: (f: Flow) => Promise<void>) {
  const fn = useRef(script);
  useEffect(() => {
    fn.current = script;
  });
  useEffect(() => {
    if (key === null) return;
    let alive = true;
    (async () => {
      while (alive) {
        try {
          await fn.current(flow);
          await flow.sleep(16);
        } catch (e) {
          // stop() externo solo corta la vuelta actual; al desmontar se termina
          if (isCancel(e) && alive) continue;
          if (isCancel(e)) return;
          throw e;
        }
      }
    })();
    return () => {
      alive = false;
      flow.stop();
    };
  }, [flow, key]);
}

/** Ejecuta un guion una sola vez (por ejemplo, al pulsar un botón). */
export async function once(run: () => Promise<void>) {
  try {
    await run();
  } catch (e) {
    if (!isCancel(e)) throw e;
  }
}

// ── Geometría ────────────────────────────────────────────────────────────

const ctrl = (a: Pt, b: Pt, bend: number): Pt => {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: mx - (dy / len) * bend, y: my + (dx / len) * bend };
};

export const wirePath = (a: Pt, b: Pt, bend = 0) => {
  const c = ctrl(a, b, bend);
  return `M${a.x} ${a.y} Q${c.x} ${c.y} ${b.x} ${b.y}`;
};

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export function along(a: Pt, b: Pt, bend: number, t: number): Pt {
  const c = ctrl(a, b, bend);
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
}

// ── Piezas SVG ───────────────────────────────────────────────────────────

export type Node = { id: string; x: number; y: number; label: string; icon: IconName; color: string; sub?: string; w?: number; h?: number };
export type NodeMap = Record<string, Pt>;
export const mapOf = (ns: Node[]): NodeMap => Object.fromEntries(ns.map((n) => [n.id, { x: n.x, y: n.y }]));

export const tint = (c: string, pct: number) => `color-mix(in srgb, ${c} ${pct}%, transparent)`;

/** Lienzo que escala al ancho disponible. */
export function Scene({ w, h, label, children, max }: { w: number; h: number; label: string; children: ReactNode; max?: number }) {
  return (
    <div
      className="overflow-hidden rounded-2xl border border-[var(--win-line)] bg-ctp-mantle"
      style={{ backgroundImage: "radial-gradient(color-mix(in srgb, var(--color-fg) 13%, transparent) 0.8px, transparent 0.8px)", backgroundSize: "18px 18px" }}
    >
      <svg viewBox={`0 0 ${w} ${h}`} className="mx-auto block h-auto w-full select-none" style={{ maxWidth: max ?? Math.round(w * 1.12) }} role="img" aria-label={label}>
        {children}
      </svg>
    </div>
  );
}

export type SvcState = "ok" | "down" | "slow" | "deploy" | "new";

/** Un servicio (o cualquier nodo): caja con ícono, nombre y estado. */
export function Svc({ n, state = "ok", hot = false, count = 1, badge, badgeColor, dim = false, onClick, title }: { n: Node; state?: SvcState; hot?: boolean; count?: number; badge?: string; badgeColor?: string; dim?: boolean; onClick?: () => void; title?: string }) {
  const w = n.w ?? 124;
  const h = n.h ?? 50;
  const x = -w / 2;
  const y = -h / 2;
  const down = state === "down";
  const stroke = down ? C.red : state === "slow" ? C.yellow : state === "deploy" ? C.blue : hot ? n.color : C.line;
  const stack = Math.min(count, 4) - 1;
  return (
    <g
      style={{ transform: `translate(${n.x}px, ${n.y}px)`, transition: "transform .8s cubic-bezier(.16,1,.3,1), opacity .4s" }}
      opacity={dim ? 0.3 : 1}
      onClick={onClick}
      className={onClick ? "cursor-pointer" : undefined}
    >
      {title && <title>{title}</title>}
      {Array.from({ length: stack }, (_, i) => stack - i).map((k) => (
        <rect key={k} x={x + k * 5} y={y - k * 5} width={w} height={h} rx={12} fill={C.card} stroke={tint(n.color, 55)} className="lrn-in" />
      ))}
      {(hot || state === "slow" || state === "deploy") && <rect x={x - 4} y={y - 4} width={w + 8} height={h + 8} rx={15} fill="none" stroke={stroke} strokeWidth={2} className="lrn-pulse" />}
      <rect x={x} y={y} width={w} height={h} rx={12} fill={C.card} stroke={stroke} strokeWidth={down || hot || state !== "ok" ? 1.8 : 1} style={{ transition: "stroke .3s" }} />
      <g opacity={down ? 0.4 : 1} style={{ transition: "opacity .3s" }}>
        <rect x={x + 9} y={-15} width={30} height={30} rx={8} fill={tint(n.color, 16)} />
        <Icon name={n.icon} x={x + 15} y={-9} width={18} height={18} className="" style={{ color: n.color }} />
        <text x={x + 47} y={n.sub ? -2 : 4} fontSize={12} fontWeight={650} fill={C.text}>
          {n.label}
        </text>
        {n.sub && (
          <text x={x + 47} y={12} fontSize={9.5} fill={C.muted}>
            {n.sub}
          </text>
        )}
      </g>
      {count > 1 && (
        <g className="lrn-in">
          <rect x={-x - 22} y={y - 9} width={30} height={17} rx={8.5} fill={n.color} />
          <text x={-x - 7} y={y + 3} fontSize={10} fontWeight={700} fill="#fff" textAnchor="middle">
            ×{count}
          </text>
        </g>
      )}
      {down && (
        <g className="lrn-in">
          <circle cx={-x - 2} cy={y + 2} r={9} fill={C.red} />
          <path d={`M${-x - 5.5} ${y - 1.5}l7 7m0-7-7 7`} stroke="#fff" strokeWidth={1.8} strokeLinecap="round" />
        </g>
      )}
      {state === "deploy" && (
        <g transform={`translate(${-x - 2} ${y + 2})`}>
          <circle r={9} fill={C.blue} />
          <path d="M-4 0a4 4 0 1 1 1.2 2.8" stroke="#fff" strokeWidth={1.6} fill="none" strokeLinecap="round">
            <animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="1s" repeatCount="indefinite" />
          </path>
        </g>
      )}
      {badge && (
        <g className="lrn-in">
          <rect x={-badge.length * 3.1 - 8} y={-y + 5} width={badge.length * 6.2 + 16} height={18} rx={9} fill={tint(badgeColor ?? C.accent, 16)} />
          <text y={-y + 17.5} fontSize={10.5} fontWeight={650} textAnchor="middle" fill={badgeColor ?? C.accent}>
            {badge}
          </text>
        </g>
      )}
    </g>
  );
}

/** Conexión entre dos puntos. */
export function Wire({ a, b, bend = 0, color = C.line, width = 1.5, dash = false, active = false, label }: { a: Pt; b: Pt; bend?: number; color?: string; width?: number; dash?: boolean; active?: boolean; label?: string }) {
  const d = wirePath(a, b, bend);
  const m = along(a, b, bend, 0.5);
  return (
    <g>
      <path d={d} fill="none" stroke={active ? C.accent : color} strokeWidth={active ? width + 0.8 : width} strokeDasharray={dash ? "5 5" : undefined} style={{ transition: "stroke .3s" }}>
        {dash && <animate attributeName="stroke-dashoffset" from="20" to="0" dur="1s" repeatCount="indefinite" />}
      </path>
      {label && (
        <g>
          <rect x={m.x - label.length * 2.9 - 6} y={m.y - 9} width={label.length * 5.8 + 12} height={17} rx={8.5} fill={C.card} stroke={C.line} />
          <text x={m.x} y={m.y + 3.5} fontSize={9.5} textAnchor="middle" fill={C.muted} fontWeight={600}>
            {label}
          </text>
        </g>
      )}
    </g>
  );
}

/** Paquetes y ondas en movimiento. */
export function Packets({ pkts, at }: { pkts: Pkt[]; at: NodeMap }) {
  return (
    <g pointerEvents="none">
      {pkts.map((p) => {
        const a = at[p.a];
        const b = at[p.b];
        if (!a || !b) return null;
        if (p.kind === "ring") return <circle key={p.id} cx={a.x} cy={a.y} r={20 + p.t * 50} fill="none" stroke={p.color} strokeWidth={2.5 * (1 - p.t)} opacity={1 - p.t} />;
        const q = along(a, b, p.bend, p.from + (p.until - p.from) * ease(p.t));
        return (
          <g key={p.id} transform={`translate(${q.x} ${q.y})`}>
            <circle r={p.r + 5} fill={p.color} opacity={0.18} />
            <circle r={p.r} fill={p.color} stroke={C.card} strokeWidth={1.5} />
            {p.label && (
              <g>
                <rect x={-p.label.length * 3 - 6} y={-p.r - 21} width={p.label.length * 6 + 12} height={16} rx={8} fill={p.color} />
                <text y={-p.r - 9.5} fontSize={9.5} fontWeight={700} fill="#fff" textAnchor="middle">
                  {p.label}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
}

// ── Piezas HTML ──────────────────────────────────────────────────────────

export function Lead({ children }: { children: ReactNode }) {
  return <p className="text-[13.5px] leading-relaxed text-ctp-subtext1">{children}</p>;
}

export function H({ children }: { children: ReactNode }) {
  return <h4 className="pt-3 text-[15px] font-semibold tracking-tight text-ctp-text">{children}</h4>;
}

export function Toggle({ on, onChange, children, tone = "accent" }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode; tone?: "accent" | "red" | "yellow" }) {
  const c = tone === "red" ? "bg-ctp-red" : tone === "yellow" ? "bg-ctp-yellow" : "bg-accent";
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="inline-flex h-8 items-center gap-2 rounded-lg bg-fg/[0.05] pr-3 pl-1.5 text-[12.5px] font-medium text-ctp-text transition hover:bg-fg/[0.09] active:scale-95">
      <span className={`relative h-[18px] w-8 rounded-full transition-colors ${on ? c : "bg-fg/20"}`}>
        <span className={`absolute top-[2px] size-[14px] rounded-full bg-white shadow transition-all ${on ? "left-[16px]" : "left-[2px]"}`} />
      </span>
      {children}
    </button>
  );
}

export function Stat({ label, value, tone = "text", hint }: { label: string; value: ReactNode; tone?: "text" | "good" | "bad" | "warn" | "accent"; hint?: string }) {
  const c = { text: "text-ctp-text", good: "text-ctp-green", bad: "text-ctp-red", warn: "text-ctp-yellow", accent: "text-accent" }[tone];
  return (
    <div className="min-w-0 rounded-xl bg-fg/[0.04] px-3 py-2" title={hint}>
      <p className="truncate text-[10.5px] font-medium tracking-wide text-ctp-overlay1 uppercase">{label}</p>
      <p className={`truncate text-[17px] font-semibold tabular-nums transition-colors ${c}`}>{value}</p>
    </div>
  );
}

export type LogLine = { id: number; text: string; tone?: "good" | "bad" | "warn" | "dim" | "accent" };

/** Bitácora en vivo (las líneas nuevas entran animadas). */
export function Log({ lines, title = "Eventos", empty = "Aún no pasa nada…", height = "h-40" }: { lines: LogLine[]; title?: string; empty?: string; height?: string }) {
  const tone = { good: "text-ctp-green", bad: "text-ctp-red", warn: "text-ctp-yellow", dim: "text-ctp-overlay1", accent: "text-accent" };
  return (
    <div className="flex flex-col overflow-hidden rounded-xl bg-ctp-crust/70">
      <p className="border-b border-fg/5 px-3 py-1.5 text-[10.5px] font-semibold tracking-wide text-ctp-overlay1 uppercase">{title}</p>
      <div className={`flex ${height} flex-col-reverse overflow-y-auto px-3 py-2 font-mono text-[11px] leading-relaxed`}>
        <div>
          {lines.length === 0 && <p className="text-ctp-overlay0">{empty}</p>}
          {lines.map((l) => (
            <p key={l.id} className={`animate-fade ${l.tone ? tone[l.tone] : "text-ctp-subtext1"}`}>
              {l.text}
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Estado de bitácora con límite de líneas. */
export function useLog(max = 60) {
  const [lines, setLines] = useState<LogLine[]>([]);
  const seq = useRef(0);
  const push = (text: string, tone?: LogLine["tone"]) => setLines((l) => [...l.slice(-(max - 1)), { id: ++seq.current, text, tone }]);
  const clear = () => setLines([]);
  return [lines, push, clear] as const;
}

export function Code({ code, lang }: { code: string; lang?: string }) {
  return (
    <div className="overflow-hidden rounded-xl bg-ctp-crust/70">
      {lang && <p className="border-b border-fg/5 px-3 py-1 text-[10.5px] font-semibold tracking-wide text-ctp-overlay1 uppercase">{lang}</p>}
      <pre className="overflow-x-auto p-3 font-mono text-[11.5px] leading-relaxed text-ctp-subtext1">{code}</pre>
    </div>
  );
}

/** Tarjeta de concepto con ícono. */
export function Idea({ icon, title, children, color = C.accent }: { icon: IconName; title: string; children: ReactNode; color?: string }) {
  return (
    <div className="flex gap-3 rounded-2xl border border-[var(--win-line)] p-3.5 transition hover:-translate-y-0.5 hover:shadow-md">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl" style={{ background: tint(color, 15), color }}>
        <Icon name={icon} className="size-[18px]" />
      </span>
      <div className="min-w-0">
        <p className="text-[13px] font-semibold text-ctp-text">{title}</p>
        <div className="mt-0.5 text-[12.5px] leading-relaxed text-ctp-subtext1">{children}</div>
      </div>
    </div>
  );
}

export const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

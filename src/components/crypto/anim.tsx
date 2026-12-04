"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/icons";

/**
 * Piezas compartidas de las animaciones de Cripto: texto que se "descifra"
 * al cambiar, resaltado de caracteres distintos y nodos/paquetes en SVG.
 * Todo respeta prefers-reduced-motion.
 */

export function useReducedMotion() {
  const [reduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  return reduced;
}

// ── Texto que se descifra ────────────────────────────────────────────────
const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=#$%&*@!?";

/** Mezcla determinista: los caracteres se van revelando de izquierda a derecha según `p` (0→1). */
function scramble(text: string, p: number, seed: number) {
  const n = text.length;
  let out = "";
  for (let i = 0; i < n; i++) {
    const c = text[i];
    if (c === " " || c === "\n" || p >= 0.2 + 0.8 * (i / n)) out += c;
    else out += GLYPHS[(i * 31 + seed * 17 + ((i * seed) % 13)) % GLYPHS.length];
  }
  return out;
}

/** Devuelve `text` animado: cada vez que cambia, pasa por caracteres al azar hasta asentarse. */
export function useScramble(text: string, duration = 650) {
  const reduced = useReducedMotion();
  const [frame, setFrame] = useState<{ for: string; value: string } | null>(null);

  useEffect(() => {
    if (reduced || !text) return;
    let raf = 0;
    let last = 0;
    let seed = 1;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = (now - t0) / duration;
      if (p >= 1) return setFrame({ for: text, value: text });
      if (now - last > 45) {
        last = now;
        setFrame({ for: text, value: scramble(text, p, seed++) });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text, duration, reduced]);

  if (reduced || !text) return text;
  // Antes de que arranque el efecto se muestra ya mezclado, sin parpadeo del valor final
  return frame?.for === text ? frame.value : scramble(text, 0, 0);
}

export function Scramble({ text, duration }: { text: string; duration?: number }) {
  return <>{useScramble(text, duration)}</>;
}

// ── Caracteres que cambian ───────────────────────────────────────────────
/** Pinta `value` y hace destellar los caracteres que difieren del valor anterior. */
export function DiffText({ value }: { value: string }) {
  const [s, setS] = useState({ cur: value, prev: value, v: 0 });
  if (s.cur !== value) setS({ cur: value, prev: s.cur, v: s.v + 1 });
  const { prev, v } = s;
  return (
    <>
      {Array.from(value, (c, i) =>
        v > 0 && c !== prev[i] ? (
          <span key={`${v}-${i}`} className="animate-[char-flash_0.9s_ease-out_both] rounded-[2px]">
            {c}
          </span>
        ) : (
          <span key={i}>{c}</span>
        ),
      )}
    </>
  );
}

// ── SVG ──────────────────────────────────────────────────────────────────
export type Tone = "accent" | "secret" | "public" | "plain" | "warn";
export const TONE_COLOR: Record<Tone, string> = {
  accent: "var(--os-accent)",
  secret: "#e5484d",
  public: "#22a55b",
  plain: "#8b8b8b",
  warn: "#d99a06",
};

export type Pt = { x: number; y: number };
export const path = (...pts: Pt[]) => pts.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.y}`).join(" ");

/** Caja con icono, título y subtítulo, centrada en `at`. */
export function SvgNode({
  at,
  w = 150,
  h = 54,
  icon,
  title,
  sub,
  tone = "accent",
  active = false,
  dim = false,
  mono = false,
  children,
}: {
  at: Pt;
  w?: number;
  h?: number;
  icon: IconName;
  title: string;
  sub?: string;
  tone?: Tone;
  active?: boolean;
  dim?: boolean;
  mono?: boolean;
  children?: ReactNode;
}) {
  const x = at.x - w / 2;
  const y = at.y - h / 2;
  const color = TONE_COLOR[tone];
  return (
    <g style={{ opacity: dim ? 0.4 : 1, transition: "opacity 400ms" }}>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx="13"
        strokeWidth={active ? 2 : 1}
        className="fill-ctp-base transition-[stroke] duration-300"
        style={{ stroke: active ? color : "color-mix(in oklab, currentColor 18%, transparent)" }}
      />
      {children}
      <rect x={x + 9} y={at.y - 15} width="30" height="30" rx="9" fill={color} opacity="0.14" />
      <Icon name={icon} x={x + 15} y={at.y - 9} width={18} height={18} className="" style={{ color }} />
      <text x={x + 48} y={sub ? at.y - 2 : at.y + 4} className="fill-ctp-text text-[12.5px] font-semibold">
        {title}
      </text>
      {sub && (
        <text x={x + 48} y={at.y + 13} className={`fill-ctp-overlay1 ${mono ? "font-mono text-[10.5px]" : "text-[10.5px]"}`}>
          {sub}
        </text>
      )}
    </g>
  );
}

/** Anillo punteado que gira alrededor de un nodo mientras trabaja. */
export function SpinRing({ at, w = 150, h = 54, tone = "accent", fast = false }: { at: Pt; w?: number; h?: number; tone?: Tone; fast?: boolean }) {
  const reduced = useReducedMotion();
  return (
    <rect
      x={at.x - w / 2 - 5}
      y={at.y - h / 2 - 5}
      width={w + 10}
      height={h + 10}
      rx="17"
      fill="none"
      strokeWidth="1.5"
      strokeDasharray="6 7"
      style={{ stroke: TONE_COLOR[tone] }}
      opacity="0.7"
    >
      {!reduced && <animate attributeName="stroke-dashoffset" from="0" to="-52" dur={fast ? "0.6s" : "2.4s"} repeatCount="indefinite" />}
    </rect>
  );
}

/** Línea de conexión punteada; con `flow` las rayas avanzan en la dirección del trazo. */
export function Wire({ d, tone = "plain", flow = false, faint = false }: { d: string; tone?: Tone; flow?: boolean; faint?: boolean }) {
  const reduced = useReducedMotion();
  return (
    <path d={d} fill="none" strokeWidth="1.75" strokeDasharray="3 5" strokeLinecap="round" style={{ stroke: TONE_COLOR[tone] }} opacity={faint ? 0.25 : 0.55}>
      {flow && !reduced && <animate attributeName="stroke-dashoffset" from="16" to="0" dur="0.8s" repeatCount="indefinite" />}
    </path>
  );
}

/**
 * `count` elementos que recorren `d` en bucle, escalonados. `children(i)` dibuja
 * cada uno centrado en 0,0. Con movimiento reducido no se dibuja nada.
 */
export function Packets({ d, dur, count = 1, delay = 0, children }: { d: string; dur: number; count?: number; delay?: number; children: (i: number) => ReactNode }) {
  const reduced = useReducedMotion();
  if (reduced) return null;
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const begin = `${delay + (i * dur) / count}s`;
        return (
          <g key={i} opacity="0">
            <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.12;0.82;1" dur={`${dur}s`} begin={begin} repeatCount="indefinite" />
            <animateMotion path={d} dur={`${dur}s`} begin={begin} repeatCount="indefinite" />
            {children(i)}
          </g>
        );
      })}
    </>
  );
}

/** Ficha redonda de color: el "paquete" por defecto. */
export function Dot({ tone, r = 5.5 }: { tone: Tone; r?: number }) {
  return <circle r={r} strokeWidth="2" className="stroke-ctp-base" style={{ fill: TONE_COLOR[tone] }} />;
}

/** Ficha con un carácter (letras del texto, bits, glifos cifrados). */
export function Glyph({ char, tone }: { char: string; tone: Tone }) {
  return (
    <g>
      <rect x="-8" y="-9" width="16" height="18" rx="5" strokeWidth="1.25" className="fill-ctp-base" style={{ stroke: TONE_COLOR[tone] }} />
      <text y="4" textAnchor="middle" className="font-mono text-[10.5px] font-semibold" style={{ fill: TONE_COLOR[tone] }}>
        {char}
      </text>
    </g>
  );
}

/** Tarjeta que envuelve cada diagrama, con un pie que explica el estado actual. */
export function DiagramCard({ label, caption, children, footer }: { label: string; caption: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <figure className="mb-5 overflow-hidden rounded-2xl border border-[var(--win-line)] bg-ctp-base">
      <div className="px-3 pt-3">{children}</div>
      <figcaption className="flex items-start gap-2 border-t border-[var(--win-line)] px-4 py-2.5 text-[12.5px] leading-relaxed text-ctp-subtext1">
        <span className="mt-0.5 shrink-0 rounded-full bg-accent/10 px-2 py-px text-[10.5px] font-semibold tracking-wide text-accent uppercase">{label}</span>
        <span key={typeof caption === "string" ? caption : undefined} className="animate-fade">
          {caption}
        </span>
      </figcaption>
      {footer}
    </figure>
  );
}

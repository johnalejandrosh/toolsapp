"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/icons";

/**
 * Piezas compartidas de las lecciones: tablas dibujadas en SVG con geometría
 * fija (así las líneas de relación caen justo en cada fila), conexiones con
 * datos que viajan por ellas y la notación "pata de gallo".
 */

// ── Colores (siguen el tema claro/oscuro) ────────────────────────────────
const mix = (v: string, pct: number) => `color-mix(in srgb, var(${v}) ${pct}%, transparent)`;
export const C = {
  accent: "var(--color-accent)",
  text: "var(--color-ctp-text)",
  sub: "var(--color-ctp-subtext1)",
  muted: "var(--color-ctp-overlay1)",
  faint: "var(--color-ctp-overlay0)",
  line: mix("--color-fg", 14),
  card: "var(--color-ctp-base)",
  head: mix("--color-fg", 5),
  green: "var(--color-ctp-green)",
  red: "var(--color-ctp-red)",
  yellow: "var(--color-ctp-yellow)",
  blue: "var(--color-ctp-blue)",
  peach: "var(--color-ctp-peach)",
  teal: "var(--color-ctp-teal)",
  pink: "var(--color-ctp-pink)",
};

export type Tone = "hl" | "good" | "bad" | "warn" | "blue" | "peach" | "dim" | "teal";
const TONE_BG: Record<Tone, string> = {
  hl: mix("--color-accent", 18),
  good: mix("--color-ctp-green", 18),
  bad: mix("--color-ctp-red", 22),
  warn: mix("--color-ctp-yellow", 20),
  blue: mix("--color-ctp-blue", 20),
  peach: mix("--color-ctp-peach", 20),
  teal: mix("--color-ctp-teal", 20),
  dim: "transparent",
};
export const toneColor = (t: Tone) => ({ hl: C.accent, good: C.green, bad: C.red, warn: C.yellow, blue: C.blue, peach: C.peach, teal: C.teal, dim: C.muted })[t];

// ── Tabla en SVG ─────────────────────────────────────────────────────────
export const RH = 26; // alto de fila
export const HH = 30; // título
export const CH = 22; // nombres de columna

export type Col = { name: string; w: number; key?: "pk" | "fk" | "pkfk"; tone?: Tone };
export type Cell = string | number | null;
export type Row = { id: string; cells: Cell[]; tone?: Tone; cellTones?: (Tone | undefined)[]; shake?: number };

export const tableWidth = (cols: Col[]) => cols.reduce((n, c) => n + c.w, 0);
export const tableHeight = (rows: number) => HH + CH + rows * RH;
/** Centro vertical de la fila i de una tabla ubicada en y. */
export const rowY = (y: number, i: number) => y + HH + CH + i * RH + RH / 2;

export function SvgTable({
  x,
  y,
  title,
  color = C.accent,
  cols,
  rows,
  opacity = 1,
  onRow,
  onHover,
  badge,
}: {
  x: number;
  y: number;
  title: string;
  color?: string;
  cols: Col[];
  rows: Row[];
  opacity?: number;
  onRow?: (i: number) => void;
  onHover?: (i: number | null) => void;
  badge?: string;
}) {
  const w = tableWidth(cols);
  const h = tableHeight(rows.length);
  const xs = cols.map((_, j) => cols.slice(0, j).reduce((n, c) => n + c.w, 0));
  return (
    <g style={{ transform: `translate(${x}px, ${y}px)`, opacity, transition: "transform .7s var(--ease-out-expo), opacity .5s" }}>
      <rect width={w} height={h} rx={10} fill={C.card} stroke={C.line} style={{ transition: "height .5s var(--ease-out-expo)" }} />
      <path d={`M0 10a10 10 0 0 1 10-10h${w - 20}a10 10 0 0 1 10 10v${HH - 10}h-${w}z`} fill={color} opacity={0.9} />
      <text x={10} y={HH / 2 + 4.5} fontSize={12.5} fontWeight={650} fill="#fff">
        {title}
      </text>
      {badge && w > title.length * 8 + badge.length * 5.6 + 28 && (
        <text x={w - 10} y={HH / 2 + 4} fontSize={10} textAnchor="end" fill="#fff" opacity={0.85}>
          {badge}
        </text>
      )}
      <rect y={HH} width={w} height={CH} fill={C.head} />
      {cols.map((c, j) => (
        <g key={c.name + j}>
          {c.tone && <rect x={xs[j]} y={HH} width={c.w} height={h - HH} fill={TONE_BG[c.tone]} style={{ transition: "fill .4s" }} />}
          {(c.key === "pk" || c.key === "pkfk") && <circle cx={xs[j] + 10} cy={HH + 11} r={3.5} fill={C.yellow} stroke="color-mix(in srgb, #000 25%, var(--color-ctp-yellow))" strokeWidth={0.8} />}
          <text x={xs[j] + (c.key === "pk" || c.key === "pkfk" ? 18 : 8)} y={HH + 15} fontSize={10.5} fontWeight={600} fill={c.key ? C.text : C.muted} fontFamily="var(--font-mono)">
            {c.name}
            {c.key === "fk" || c.key === "pkfk" ? " ↗" : ""}
          </text>
        </g>
      ))}
      {rows.map((r, i) => (
        <g
          key={r.id}
          style={{ transform: `translateY(${HH + CH + i * RH}px)`, transition: "transform .5s var(--ease-out-expo), opacity .4s", opacity: r.tone === "dim" ? 0.3 : 1, cursor: onRow ? "pointer" : undefined }}
          onClick={onRow ? () => onRow(i) : undefined}
          onPointerEnter={onHover ? () => onHover(i) : undefined}
          onPointerLeave={onHover ? () => onHover(null) : undefined}
        >
          <g key={r.shake ?? 0} className={r.shake ? "lrn-shake" : "lrn-in"}>
          <rect width={w} height={RH} fill={r.tone && r.tone !== "dim" ? TONE_BG[r.tone] : "transparent"} style={{ transition: "fill .35s" }} />
          {i > 0 && <line x1={0} x2={w} y1={0} y2={0} stroke={C.line} />}
          {r.cells.map((v, j) => {
            const t = r.cellTones?.[j];
            return (
              <g key={j}>
                {t && <rect x={xs[j] + 2} y={3} width={cols[j].w - 4} height={RH - 6} rx={5} fill={TONE_BG[t]} stroke={toneColor(t)} strokeOpacity={0.6} style={{ transition: "fill .35s" }} />}
                <text x={xs[j] + 8} y={RH / 2 + 4} fontSize={11.5} fill={v === null ? C.faint : C.text} fontStyle={v === null ? "italic" : undefined} fontFamily="var(--font-mono)">
                  {v === null ? "NULL" : String(v)}
                </text>
              </g>
            );
          })}
          </g>
        </g>
      ))}
    </g>
  );
}

// ── Conexiones ───────────────────────────────────────────────────────────
export type Pt = { x: number; y: number };

/** Curva horizontal entre dos puntos (o un arco a la derecha si van al mismo lado). */
export function linkPath(a: Pt, b: Pt, loop = 0) {
  if (loop) return `M${a.x} ${a.y} C${a.x + loop} ${a.y} ${b.x + loop} ${b.y} ${b.x} ${b.y}`;
  const dx = Math.max(30, Math.abs(b.x - a.x) / 2);
  const s = b.x >= a.x ? 1 : -1;
  return `M${a.x} ${a.y} C${a.x + dx * s} ${a.y} ${b.x - dx * s} ${b.y} ${b.x} ${b.y}`;
}

/** Línea de relación que se dibuja al aparecer; si está activa, viajan datos por ella. */
export function Link({ a, b, color = C.accent, active = false, faint = false, loop = 0, dash = false }: { a: Pt; b: Pt; color?: string; active?: boolean; faint?: boolean; loop?: number; dash?: boolean }) {
  const d = linkPath(a, b, loop);
  return (
    <g style={{ transition: "opacity .3s" }} opacity={faint ? 0.18 : 1} pointerEvents="none">
      <path d={d} fill="none" stroke={color} strokeWidth={active ? 2.2 : 1.4} pathLength={1} className="lrn-draw" strokeDasharray={dash ? "0.02 0.015" : undefined} style={dash ? { animation: "none", strokeDashoffset: 0 } : undefined} />
      <circle cx={a.x} cy={a.y} r={3} fill={color} />
      <circle cx={b.x} cy={b.y} r={3} fill={color} />
      {active && (
        <circle r={4} fill={color}>
          <animateMotion dur="1.3s" repeatCount="indefinite" path={d} />
        </circle>
      )}
    </g>
  );
}

/** Extremo de una relación en notación pata de gallo. dir = 1 si la tabla queda a la derecha del punto. */
export function CrowEnd({ x, y, dir, kind, color = C.text }: { x: number; y: number; dir: 1 | -1; kind: "one" | "zeroOne" | "many" | "zeroMany" | "oneMany"; color?: string }) {
  const p = (dx: number) => x + dx * dir;
  const many = kind === "many" || kind === "zeroMany" || kind === "oneMany";
  return (
    <g stroke={color} strokeWidth={1.6} fill="none" style={{ transition: "all .4s" }}>
      {many ? (
        <path d={`M${p(0)} ${y - 9} L${p(-14)} ${y} L${p(0)} ${y + 9}`} />
      ) : (
        <line x1={p(-6)} x2={p(-6)} y1={y - 8} y2={y + 8} />
      )}
      {(kind === "one" || kind === "oneMany") && <line x1={p(-20)} x2={p(-20)} y1={y - 8} y2={y + 8} />}
      {(kind === "zeroOne" || kind === "zeroMany") && <circle cx={p(-24)} cy={y} r={5} fill={C.card} />}
    </g>
  );
}

// ── Controles de reproducción ────────────────────────────────────────────

/** Avanza un contador cada `ms` mientras `playing`; se detiene al llegar a `max`. */
export function useTicker(playing: boolean, ms: number, max: number, onEnd?: () => void) {
  const [step, setStep] = useState(0);
  const end = useRef(onEnd);
  useEffect(() => {
    end.current = onEnd;
  });
  useEffect(() => {
    if (!playing) return;
    if (step >= max) {
      end.current?.();
      return;
    }
    const id = setTimeout(() => setStep((s) => Math.min(max, s + 1)), ms);
    return () => clearTimeout(id);
  }, [playing, ms, max, step]);
  return [step, setStep] as const;
}

export function Btn({ icon, children, onClick, primary, disabled, active, title }: { icon?: IconName; children?: ReactNode; onClick: () => void; primary?: boolean; disabled?: boolean; active?: boolean; title?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium transition active:scale-95 disabled:pointer-events-none disabled:opacity-35 ${
        primary ? "bg-accent text-white hover:brightness-110" : active ? "bg-accent/15 text-accent" : "bg-fg/[0.06] text-ctp-text hover:bg-fg/[0.1]"
      }`}
    >
      {icon && <Icon name={icon} className="size-3.5" />}
      {children}
    </button>
  );
}

export function Chips<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { id: T; label: string; hint?: string }[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          title={o.hint}
          className={`rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition active:scale-95 ${value === o.id ? "bg-accent text-white shadow-sm" : "bg-fg/[0.06] text-ctp-subtext1 hover:bg-fg/[0.1] hover:text-ctp-text"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Lienzo SVG que escala al ancho disponible. */
export function Stage({ w, h, children, label }: { w: number; h: number; children: ReactNode; label: string }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--win-line)] bg-ctp-mantle">
      <svg viewBox={`0 0 ${w} ${h}`} className="block h-auto w-full select-none" role="img" aria-label={label} style={{ transition: "all .5s" }}>
        {children}
      </svg>
    </div>
  );
}

/** Tarjeta de explicación. */
export function Note({ tone = "hl", title, children }: { tone?: Tone; title?: string; children: ReactNode }) {
  return (
    <div className="animate-fade rounded-xl border-l-[3px] bg-fg/[0.04] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-ctp-subtext1" style={{ borderColor: toneColor(tone) }}>
      {title && <p className="mb-0.5 font-semibold text-ctp-text">{title}</p>}
      {children}
    </div>
  );
}

/** SQL con resaltado mínimo de palabras clave. */
export function Sql({ code }: { code: string }) {
  const KW =
    /\b(CREATE|TABLE|PRIMARY|KEY|FOREIGN|REFERENCES|UNIQUE|NOT|NULL|ON|DELETE|UPDATE|CASCADE|SET|RESTRICT|SELECT|FROM|JOIN|INNER|LEFT|RIGHT|FULL|OUTER|WHERE|IS|AS|INTEGER|VARCHAR|DATE|NUMERIC|INT|TEXT|CHECK|DEFAULT|AND|OR|INSERT|INTO|VALUES|ORDER|BY)\b/g;
  return (
    <pre className="overflow-x-auto rounded-xl bg-ctp-crust/70 p-3 font-mono text-[11.5px] leading-relaxed text-ctp-subtext1">
      {code.split("\n").map((line, i) => {
        const [body, comment] = line.split(/(?=--)/);
        const parts = body.split(KW);
        return (
          <div key={i}>
            {parts.map((p, j) => (j % 2 ? <span key={j} className="font-semibold text-accent">{p}</span> : <span key={j}>{p}</span>))}
            {comment && <span className="text-ctp-overlay0 italic">{comment}</span>}
            {!line && " "}
          </div>
        );
      })}
    </pre>
  );
}

"use client";

import { createContext, useContext, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/icons";
import { formatValue, refTitle, type AppModel, type Cell, type Entity, type Field, type ManyLink, type Row, type Store } from "@/lib/er/app-sim";
import type { Dialect } from "@/lib/er/model";

/** Piezas compartidas del simulador de app. */

export type Route = { v: "home" } | { v: "list"; e: string } | { v: "detail"; e: string; k: string };

export type FormReq = {
  id: number;
  e: string;
  row: Row | null;
  preset?: Record<string, Cell>;
  lock?: string[];
  onSaved?: (row: Row) => void;
};

export type Sim = {
  app: AppModel;
  store: Store;
  dialect: Dialect;
  learn: boolean;
  go: (r: Route) => void;
  edit: (e: Entity, row: Row | null, opts?: Omit<FormReq, "id" | "e" | "row">) => void;
  remove: (e: Entity, row: Row) => void;
  link: (l: ManyLink, owner: Row, rows: Row[]) => void;
};

export const SimCtx = createContext<Sim | null>(null);
export const useSim = () => useContext(SimCtx)!;

export const ENTITY_ICON = (icon: string): IconName =>
  (({ user: "user", package: "package", cart: "cart", card: "card", tag: "tag", calendar: "calendar", file: "file", chat: "chat", truck: "truck", building: "building", pin: "pin", book: "book", key: "key", layers: "layers", check: "check", star: "star" }) as Record<string, IconName>)[icon] ?? "table";

const PALETTE = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#ec4899", "#8b5cf6", "#14b8a6", "#f97316", "#64748b"];
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);
export const colorFor = (s: string) => PALETTE[Math.abs(hash(s)) % PALETTE.length];

export function EntityTile({ e, size = "md" }: { e: Entity; size?: "sm" | "md" | "lg" }) {
  const cls = size === "lg" ? "size-11 rounded-2xl" : size === "sm" ? "size-6 rounded-md" : "size-8 rounded-lg";
  const ic = size === "lg" ? "size-5" : size === "sm" ? "size-3.5" : "size-4";
  return (
    <span className={`grid shrink-0 place-items-center ${cls}`} style={{ background: `color-mix(in srgb, ${e.color} 15%, transparent)`, color: e.color }}>
      <Icon name={ENTITY_ICON(e.icon)} className={ic} />
    </span>
  );
}

/** Avatar con iniciales para registros con nombre; ícono de la entidad para el resto. */
export function Avatar({ e, title, size = "md" }: { e: Entity; title: string; size?: "sm" | "md" | "lg" | "xl" }) {
  const named = e.title.length > 0 && e.layout === "cards";
  const cls = { sm: "size-6 text-[9.5px] rounded-md", md: "size-8 text-[11px] rounded-lg", lg: "size-10 text-[13px] rounded-xl", xl: "size-16 text-[20px] rounded-2xl" }[size];
  if (!named) {
    const ic = { sm: "size-3.5", md: "size-4", lg: "size-5", xl: "size-7" }[size];
    return (
      <span className={`grid shrink-0 place-items-center ${cls}`} style={{ background: `color-mix(in srgb, ${e.color} 14%, transparent)`, color: e.color }}>
        <Icon name={ENTITY_ICON(e.icon)} className={ic} />
      </span>
    );
  }
  const words = title.replace(/[^\p{L}\p{N}\s@._-]/gu, "").split(/[\s@._-]+/).filter(Boolean);
  const ini = ((words[0]?.[0] ?? "?") + (words[1]?.[0] ?? "")).toUpperCase();
  const c = colorFor(title);
  return (
    <span className={`grid shrink-0 place-items-center font-semibold text-white ${cls}`} style={{ background: `linear-gradient(135deg, ${c}, color-mix(in srgb, ${c} 70%, #000))` }}>
      {ini}
    </span>
  );
}

const GOOD = /(activ|pagad|complet|entregad|aprobad|publicad|confirmad|^ok$|done|success|exito|éxito|cerrad|resuelt|paid|active|delivered|approved|published|enabled|disponible|vigente|^si$|^sí$|true|ingreso|entrada)/i;
const WARN = /(pendient|proceso|espera|borrador|draft|pending|review|revisi|enviad|shipped|progress|parcial|reservad|warn|media|medium)/i;
const BAD = /(cancel|rechaz|inactiv|error|fall|vencid|bloquead|suspend|expir|devuelt|anulad|disabled|failed|rejected|deleted|agotad|alta$|high|urgent|critic|salida|egreso)/i;
const INFO = /(nuevo|new|abiert|open|info|baja|low|basic|básic|free)/i;

export function chipColor(v: string) {
  // Primero lo negativo: "inactivo" no debe quedar verde por contener "activ"
  if (BAD.test(v)) return "#dc2626";
  if (GOOD.test(v)) return "#16a34a";
  if (WARN.test(v)) return "#d97706";
  if (INFO.test(v)) return "#2563eb";
  return colorFor(v);
}

export function Chip({ value, size = "md" }: { value: string; size?: "sm" | "md" }) {
  const c = chipColor(value);
  return (
    <span className={`inline-flex max-w-full items-center gap-1.5 rounded-full font-medium whitespace-nowrap ${size === "sm" ? "px-2 py-0.5 text-[10.5px]" : "px-2.5 py-0.5 text-[11.5px]"}`} style={{ background: `color-mix(in srgb, ${c} 13%, transparent)`, color: c }}>
      <span className="size-1.5 shrink-0 rounded-full" style={{ background: c }} />
      <span className="truncate">{value}</span>
    </span>
  );
}

/** Valor de un campo con el formato y el control visual que le corresponde. */
export function Value({ f, v, stop }: { f: Field; v: Cell; stop?: boolean }) {
  const { app, store, go } = useSim();
  if (v === null || v === undefined || v === "") return <span className="text-ctp-overlay0">—</span>;
  if (f.fk) {
    const target = app.byId.get(f.fk.target)!;
    const text = refTitle(app, f, v, store);
    const row = store[target.id]?.find((r) => String(r.v[f.fk!.targetCol]) === String(v));
    return (
      <button
        type="button"
        onClick={(ev) => {
          if (stop) ev.stopPropagation();
          if (row) go({ v: "detail", e: target.id, k: row.k });
        }}
        className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-fg/[0.05] py-0.5 pr-2 pl-0.5 text-[12px] font-medium transition hover:bg-accent/12 hover:text-accent"
        title={`Ver ${target.singular.toLowerCase()}`}
      >
        <Avatar e={target} title={text} size="sm" />
        <span className="truncate">{text}</span>
      </button>
    );
  }
  if (f.kind === "enum" || (f.options && f.options.length)) return <Chip value={String(v)} />;
  if (f.kind === "bool") {
    const on = v === true || v === 1 || v === "1" || v === "true";
    return (
      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${on ? "bg-ctp-green/12 text-ctp-green" : "bg-fg/[0.06] text-ctp-overlay1"}`}>
        {on ? <Icon name="check" className="size-3" /> : <Icon name="minus" className="size-3" />}
        {on ? "Sí" : "No"}
      </span>
    );
  }
  if (f.kind === "money") return <span className="font-semibold tabular-nums">{formatValue(f, v)}</span>;
  if (f.kind === "int" || f.kind === "dec") return <span className="tabular-nums">{formatValue(f, v)}</span>;
  if (f.kind === "color")
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-[12px]">
        <span className="size-3.5 rounded border border-fg/10" style={{ background: String(v) }} />
        {String(v)}
      </span>
    );
  if (f.kind === "url")
    return (
      <a href={String(v)} target="_blank" rel="noreferrer noopener" onClick={(ev) => ev.stopPropagation()} className="inline-flex max-w-full items-center gap-1 text-accent hover:underline">
        <span className="truncate">{String(v).replace(/^https?:\/\//, "")}</span>
        <Icon name="external" className="size-3 shrink-0" />
      </a>
    );
  if (f.kind === "email") return <span className="truncate text-ctp-subtext1">{String(v)}</span>;
  if (f.kind === "uuid" || f.kind === "json") return <span className="truncate font-mono text-[11.5px] text-ctp-subtext1">{formatValue(f, v)}</span>;
  if (f.kind === "date" || f.kind === "datetime") return <span className="whitespace-nowrap text-ctp-subtext1">{formatValue(f, v)}</span>;
  return <span className="truncate">{formatValue(f, v)}</span>;
}

const KW =
  /\b(SELECT|FROM|WHERE|AND|OR|LEFT|RIGHT|INNER|JOIN|ON|AS|INSERT|INTO|VALUES|UPDATE|SET|DELETE|NULL|TRUE|FALSE|ORDER|BY|LIMIT|CASCADE)\b/g;

export function SqlBlock({ code, className = "" }: { code: string; className?: string }) {
  return (
    <pre className={`overflow-x-auto rounded-xl bg-ctp-crust/70 p-3 font-mono text-[11.5px] leading-relaxed text-ctp-subtext1 ${className}`}>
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

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-[var(--win-line)] bg-ctp-base shadow-[0_1px_2px_rgb(0_0_0/0.04)] ${className}`}>{children}</div>;
}

export function PrimaryBtn({ children, onClick, icon = "plus", type = "button", danger }: { children: ReactNode; onClick?: () => void; icon?: IconName; type?: "button" | "submit"; danger?: boolean }) {
  return (
    <button
      type={type}
      onClick={onClick}
      className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-[12.5px] font-semibold text-white shadow-sm transition hover:brightness-110 active:scale-[0.97] ${danger ? "bg-ctp-red" : "bg-accent"}`}
    >
      <Icon name={icon} className="size-4" />
      {children}
    </button>
  );
}

export function GhostBtn({ children, onClick, icon, active, title }: { children?: ReactNode; onClick: () => void; icon?: IconName; active?: boolean; title?: string }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-[12.5px] font-medium transition active:scale-[0.97] ${active ? "bg-accent/12 text-accent" : "text-ctp-subtext1 hover:bg-fg/[0.06] hover:text-ctp-text"}`}
    >
      {icon && <Icon name={icon} className="size-4" />}
      {children}
    </button>
  );
}

export const plural = (n: number, e: Entity) => `${n} ${n === 1 ? e.singular.toLowerCase() : e.label.toLowerCase()}`;

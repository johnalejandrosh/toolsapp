import { cardinality, fkColumnIds, type Relation, type Schema, type Table } from "@/lib/er/model";

/** Medidas de las tablas (texto medido con canvas) y trazado de las relaciones. */

export const HEAD_H = 38;
export const ROW_H = 26;
export const PAD_B = 6;
export const MIN_W = 200;
export const MAX_W = 460;

let ctx: CanvasRenderingContext2D | null = null;
const cache = new Map<string, number>();
let families = { sans: "system-ui, sans-serif", mono: "ui-monospace, monospace" };

/** Lee las fuentes reales de la app; se llama otra vez cuando terminan de cargar. */
export function refreshFonts() {
  const cs = getComputedStyle(document.body);
  const mono = cs.getPropertyValue("--font-geist-mono").trim();
  families = { sans: cs.fontFamily || families.sans, mono: mono ? `${mono}, ui-monospace, monospace` : families.mono };
  cache.clear();
  sizeCache = new WeakMap();
}

export const FONT = {
  head: () => `600 13px ${families.sans}`,
  name: () => `500 12.5px ${families.sans}`,
  type: () => `400 11px ${families.mono}`,
  families: () => families,
};

export function textWidth(text: string, font: string) {
  const k = `${font}|${text}`;
  const hit = cache.get(k);
  if (hit !== undefined) return hit;
  ctx ??= document.createElement("canvas").getContext("2d");
  if (!ctx) return text.length * 7;
  ctx.font = font;
  const w = ctx.measureText(text).width;
  cache.set(k, w);
  return w;
}

let sizeCache = new WeakMap<Table, { w: number; h: number; typeX: number }>();

/** Ancho/alto de una tabla. Se memoiza por objeto: cambia solo si la tabla cambia. */
export function tableSize(t: Table) {
  const hit = sizeCache.get(t);
  if (hit) return hit;
  const head = 16 + 22 + textWidth(t.name, FONT.head()) + 14 + 26 + 12;
  let nameMax = 0;
  let typeMax = 0;
  for (const c of t.columns) {
    nameMax = Math.max(nameMax, textWidth(c.name, FONT.name()) + (c.unique && !c.pk ? 24 : 0));
    typeMax = Math.max(typeMax, textWidth(c.type + (!c.notNull && !c.pk ? "?" : ""), FONT.type()));
  }
  const body = 12 + 20 + nameMax + 22 + typeMax + 14;
  const w = Math.round(Math.min(MAX_W, Math.max(MIN_W, head, body)));
  const h = HEAD_H + Math.max(1, t.columns.length) * ROW_H + PAD_B;
  const out = { w, h, typeX: w - 14 };
  sizeCache.set(t, out);
  return out;
}

export const rowY = (t: Table, index: number) => t.y + HEAD_H + index * ROW_H + ROW_H / 2;

export type Pt = { x: number; y: number };
export type EdgeGeom = { d: string; a: Pt; b: Pt; dirA: 1 | -1; dirB: 1 | -1; mid: Pt; one: boolean; optional: boolean };

const bez = (p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number) => {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
};

/** Curva de la columna hija (a) a la columna referenciada (b), saliendo por el costado más cercano. */
export function edgeGeometry(s: Schema, r: Relation, byId: Map<string, Table>): EdgeGeom | null {
  const ft = byId.get(r.fromTable);
  const tt = byId.get(r.toTable);
  if (!ft || !tt) return null;
  const fi = Math.max(0, ft.columns.findIndex((c) => c.id === r.fromColumns[0]));
  const ti = Math.max(0, tt.columns.findIndex((c) => c.id === r.toColumns[0]));
  const fs = tableSize(ft);
  const ts = tableSize(tt);
  const ay = rowY(ft, fi);
  const by = rowY(tt, ti);
  const { one, optional } = cardinality(s, r);
  const M = 26; // espacio para los símbolos de cardinalidad

  if (ft.id === tt.id) {
    const x = ft.x + fs.w;
    const a = { x, y: ay };
    const b = { x, y: by };
    const out = 60 + Math.abs(fi - ti) * 4;
    const p1 = { x: x + out, y: ay };
    const p2 = { x: x + out, y: by };
    return { d: `M${a.x} ${a.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${b.x} ${b.y}`, a, b, dirA: 1, dirB: 1, mid: bez(a, p1, p2, b, 0.5), one, optional };
  }

  let dirA: 1 | -1;
  let dirB: 1 | -1;
  if (ft.x + fs.w + 2 * M <= tt.x) [dirA, dirB] = [1, -1];
  else if (tt.x + ts.w + 2 * M <= ft.x) [dirA, dirB] = [-1, 1];
  // Se solapan en X: ambos por el mismo costado
  else [dirA, dirB] = ft.x + fs.w / 2 > tt.x + ts.w / 2 ? [-1, -1] : [1, 1];
  const a = { x: dirA === 1 ? ft.x + fs.w : ft.x, y: ay };
  const b = { x: dirB === 1 ? tt.x + ts.w : tt.x, y: by };
  const span = Math.abs(b.x - a.x);
  const k = dirA === dirB ? Math.max(70, span / 2 + 50) : Math.max(60, span / 2);
  const p1 = { x: a.x + dirA * k, y: a.y };
  const p2 = { x: b.x + dirB * k, y: b.y };
  return { d: `M${a.x} ${a.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${b.x} ${b.y}`, a, b, dirA, dirB, mid: bez(a, p1, p2, b, 0.5), one, optional };
}

/** Columnas que participan en relaciones, para pintar el icono de FK. */
export function fkSet(s: Schema, t: Table) {
  return fkColumnIds(s, t.id);
}

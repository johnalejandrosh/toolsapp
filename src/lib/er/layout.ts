import type { Schema, Table } from "./model";

type Size = (t: Table) => { w: number; h: number };
export type Positions = Record<string, { x: number; y: number }>;

const GAP_X = 110;
const GAP_Y = 44;
const COMP_GAP = 120;

/**
 * Orden automático por capas: las tablas referenciadas (padres) a la izquierda
 * y sus hijas a la derecha. Dentro de cada capa se ordena por baricentro para
 * cruzar menos líneas. Las tablas sueltas van en una cuadrícula al final.
 */
export function autoLayout(s: Schema, size: Size, only?: Set<string>): Positions {
  const tables = only ? s.tables.filter((t) => only.has(t.id)) : s.tables;
  const ids = new Set(tables.map((t) => t.id));
  const parents = new Map<string, Set<string>>();
  const neighbors = new Map<string, Set<string>>();
  for (const t of tables) {
    parents.set(t.id, new Set());
    neighbors.set(t.id, new Set());
  }
  for (const r of s.relations) {
    if (r.fromTable === r.toTable || !ids.has(r.fromTable) || !ids.has(r.toTable)) continue;
    parents.get(r.fromTable)!.add(r.toTable);
    neighbors.get(r.fromTable)!.add(r.toTable);
    neighbors.get(r.toTable)!.add(r.fromTable);
  }

  // Componentes conexos
  const seen = new Set<string>();
  const comps: string[][] = [];
  for (const t of tables) {
    if (seen.has(t.id)) continue;
    const comp: string[] = [];
    const stack = [t.id];
    seen.add(t.id);
    while (stack.length) {
      const id = stack.pop()!;
      comp.push(id);
      for (const n of neighbors.get(id)!) {
        if (seen.has(n)) continue;
        seen.add(n);
        stack.push(n);
      }
    }
    comps.push(comp);
  }
  const byId = new Map(tables.map((t) => [t.id, t]));
  const pos: Positions = {};
  const groups = comps.filter((c) => c.length > 1).sort((a, b) => b.length - a.length);
  const singles = comps.filter((c) => c.length === 1).map((c) => c[0]);

  let offsetY = 0;
  let maxW = 0;
  for (const comp of groups) {
    // Rango = 1 + rango máximo de sus padres (los ciclos se cortan)
    const rank = new Map<string, number>();
    const visiting = new Set<string>();
    const rankOf = (id: string): number => {
      if (rank.has(id)) return rank.get(id)!;
      if (visiting.has(id)) return 0;
      visiting.add(id);
      let r = 0;
      for (const p of parents.get(id)!) r = Math.max(r, rankOf(p) + 1);
      visiting.delete(id);
      rank.set(id, r);
      return r;
    };
    comp.forEach(rankOf);
    const layers: string[][] = [];
    for (const id of comp) (layers[rank.get(id)!] ??= []).push(id);
    const compact = layers.filter(Boolean);

    // Baricentro: dos pasadas para reducir cruces
    const index = new Map<string, number>();
    compact.forEach((l) => l.forEach((id, i) => index.set(id, i)));
    const sweep = (layer: string[]) => {
      const score = (id: string) => {
        const ns = [...neighbors.get(id)!].filter((n) => index.has(n));
        return ns.length ? ns.reduce((a, n) => a + index.get(n)!, 0) / ns.length : index.get(id)!;
      };
      layer.sort((a, b) => score(a) - score(b));
      layer.forEach((id, i) => index.set(id, i));
    };
    for (let k = 0; k < 3; k++) {
      compact.slice(1).forEach(sweep);
      compact.slice(0, -1).reverse().forEach(sweep);
    }

    const heights = compact.map((l) => l.reduce((a, id) => a + size(byId.get(id)!).h, 0) + GAP_Y * (l.length - 1));
    const tallest = Math.max(...heights);
    let x = 0;
    compact.forEach((layer, li) => {
      const w = Math.max(...layer.map((id) => size(byId.get(id)!).w));
      let y = offsetY + (tallest - heights[li]) / 2;
      for (const id of layer) {
        pos[id] = { x, y };
        y += size(byId.get(id)!).h + GAP_Y;
      }
      x += w + GAP_X;
    });
    maxW = Math.max(maxW, x - GAP_X);
    offsetY += tallest + COMP_GAP;
  }

  // Tablas sin relaciones: cuadrícula
  if (singles.length) {
    const cols = Math.max(1, Math.min(singles.length, Math.round(Math.sqrt(singles.length * 1.6)), groups.length ? Math.max(2, Math.floor((maxW + GAP_X) / 280)) : 99));
    let x = 0;
    let rowH = 0;
    singles.forEach((id, i) => {
      const { w, h } = size(byId.get(id)!);
      if (i && i % cols === 0) {
        x = 0;
        offsetY += rowH + GAP_Y;
        rowH = 0;
      }
      pos[id] = { x, y: offsetY };
      x += Math.max(w, 220) + GAP_X / 2;
      rowH = Math.max(rowH, h);
    });
  }
  return pos;
}

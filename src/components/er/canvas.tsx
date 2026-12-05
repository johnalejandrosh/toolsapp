"use client";

import { memo, useEffect, useId, useMemo, useRef, useState, type RefObject } from "react";
import { Icon } from "@/components/ui/icons";
import { bounds, fkColumnIds, type Relation, type Schema, type Table } from "@/lib/er/model";
import { edgeGeometry, FONT, HEAD_H, ROW_H, tableSize, textWidth, type EdgeGeom } from "./geometry";

export type Viewport = { x: number; y: number; k: number };
export type Selection = { kind: "table"; id: string } | { kind: "relation"; id: string } | null;
type Hover = { table?: string; column?: string; relation?: string };
type Drag =
  | { kind: "pan"; sx: number; sy: number; vx: number; vy: number; moved: boolean }
  | { kind: "table"; id: string; sx: number; sy: number; ox: number; oy: number; moved: boolean }
  | { kind: "link"; table: string; column: string; from: { x: number; y: number } };

export const MIN_K = 0.15;
export const MAX_K = 2.5;
const SNAP = 8;

type Props = {
  schema: Schema;
  viewport: Viewport;
  setViewport: (fn: (v: Viewport) => Viewport) => void;
  selection: Selection;
  onSelect: (s: Selection) => void;
  onMoveStart: () => void;
  onMove: (id: string, x: number, y: number) => void;
  onMoveEnd: () => void;
  onLink: (fromTable: string, fromColumn: string, toTable: string, toColumn: string | null) => void;
  onCreateAt: (x: number, y: number) => void;
  /** Doble clic sobre una tabla o relación: abrir sus propiedades. */
  onOpen: (s: Selection) => void;
  onDragChange: (dragging: boolean) => void;
  search: string;
  svgRef: RefObject<SVGSVGElement | null>;
  onSize: (s: { w: number; h: number }) => void;
};

export function ErCanvas(p: Props) {
  const { schema, viewport: vp, setViewport, selection, svgRef } = p;
  const gridId = useId().replace(/:/g, "");
  const drag = useRef<Drag | null>(null);
  const [hover, setHover] = useState<Hover>({});
  const [dragging, setDragging] = useState<"pan" | "table" | null>(null);
  const [link, setLink] = useState<{ from: { x: number; y: number }; to: { x: number; y: number }; target?: { table: string; column?: string } } | null>(null);

  const byId = useMemo(() => new Map(schema.tables.map((t) => [t.id, t])), [schema.tables]);
  const edges = useMemo(
    () => schema.relations.map((r) => ({ r, g: edgeGeometry(schema, r, byId) })).filter((e): e is { r: Relation; g: EdgeGeom } => !!e.g),
    [schema, byId],
  );

  // Qué resaltar según hover/selección
  const active = useMemo(() => {
    const rels = new Set<string>();
    const cols = new Set<string>();
    const tables = new Set<string>();
    const focusTable = hover.table ?? (selection?.kind === "table" ? selection.id : undefined);
    const selRel = selection?.kind === "relation" ? selection.id : undefined;
    for (const r of schema.relations) {
      let on = false;
      if (hover.relation === r.id || selRel === r.id) on = true;
      else if (hover.column) on = r.fromColumns.includes(hover.column) || r.toColumns.includes(hover.column);
      else if (focusTable) on = r.fromTable === focusTable || r.toTable === focusTable;
      if (!on) continue;
      rels.add(r.id);
      tables.add(r.fromTable).add(r.toTable);
      r.fromColumns.forEach((c) => cols.add(c));
      r.toColumns.forEach((c) => cols.add(c));
    }
    if (hover.table) tables.add(hover.table);
    if (hover.column) cols.add(hover.column);
    return { rels, cols, tables, dimming: !dragging && !link && !!(hover.table || hover.relation) };
  }, [schema.relations, hover, selection, dragging, link]);

  const q = p.search.trim().toLowerCase();
  const matches = useMemo(() => {
    if (!q) return null;
    return new Set(schema.tables.filter((t) => t.name.toLowerCase().includes(q) || t.columns.some((c) => c.name.toLowerCase().includes(q))).map((t) => t.id));
  }, [schema.tables, q]);

  // Tamaño del lienzo
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => p.onSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rueda: zoom hacia el puntero (sin Ctrl). Shift + rueda o el desplazamiento
  // horizontal del trackpad mueven el lienzo.
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const f = e.deltaMode ? 16 : 1;
      const pan = e.shiftKey || (!e.ctrlKey && !e.metaKey && Math.abs(e.deltaX) > Math.abs(e.deltaY));
      if (pan) {
        setViewport((v) => ({ ...v, x: v.x - (e.shiftKey ? e.deltaY : e.deltaX) * f, y: v.y - (e.shiftKey ? 0 : e.deltaY) * f }));
        return;
      }
      // Pellizco del trackpad llega con ctrlKey y deltas pequeños: más sensible
      const rate = e.ctrlKey || e.metaKey ? 0.01 : 0.0015;
      const dy = Math.max(-120, Math.min(120, e.deltaY * f));
      setViewport((v) => {
        const k = Math.min(MAX_K, Math.max(MIN_K, v.k * Math.exp(-dy * rate)));
        return { k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [svgRef, setViewport]);

  const world = (clientX: number, clientY: number) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return { x: (clientX - rect.left - vp.x) / vp.k, y: (clientY - rect.top - vp.y) / vp.k };
  };

  const targetAt = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y);
    const row = el?.closest<SVGElement>("[data-col]");
    if (row) return { table: row.dataset.table!, column: row.dataset.col };
    const t = el?.closest<SVGElement>("[data-table]");
    return t ? { table: t.dataset.table! } : undefined;
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 && e.button !== 1) return;
    const el = e.target as Element;
    const svg = e.currentTarget;
    e.preventDefault(); // evita seleccionar texto de la página al arrastrar
    (document.activeElement as HTMLElement | null)?.blur?.();
    svg.setPointerCapture(e.pointerId);
    const handle = el.closest<SVGElement>("[data-handle]");
    if (handle && e.button === 0) {
      const t = byId.get(handle.dataset.table!)!;
      const i = t.columns.findIndex((c) => c.id === handle.dataset.col);
      const from = { x: t.x + tableSize(t).w, y: t.y + HEAD_H + i * ROW_H + ROW_H / 2 };
      drag.current = { kind: "link", table: t.id, column: handle.dataset.col!, from };
      setLink({ from, to: world(e.clientX, e.clientY) });
      return;
    }
    const tableEl = el.closest<SVGElement>("[data-table]");
    if (tableEl && e.button === 0) {
      const t = byId.get(tableEl.dataset.table!)!;
      drag.current = { kind: "table", id: t.id, sx: e.clientX, sy: e.clientY, ox: t.x, oy: t.y, moved: false };
      p.onSelect({ kind: "table", id: t.id });
      return;
    }
    const relEl = el.closest<SVGElement>("[data-rel]");
    if (relEl && e.button === 0) {
      p.onSelect({ kind: "relation", id: relEl.dataset.rel! });
      return;
    }
    drag.current = { kind: "pan", sx: e.clientX, sy: e.clientY, vx: vp.x, vy: vp.y, moved: false };
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d) {
      const el = e.target as Element;
      const rel = el.closest<SVGElement>("[data-rel]")?.dataset.rel;
      const row = el.closest<SVGElement>("[data-col]");
      const table = el.closest<SVGElement>("[data-table]")?.dataset.table;
      const next: Hover = { table, column: row?.dataset.col, relation: rel };
      if (next.table !== hover.table || next.column !== hover.column || next.relation !== hover.relation) setHover(next);
      return;
    }
    if (d.kind === "pan") {
      const dx = e.clientX - d.sx;
      const dy = e.clientY - d.sy;
      if (!d.moved && Math.hypot(dx, dy) < 3) return;
      if (!d.moved) {
        setDragging("pan");
        p.onDragChange(true);
      }
      d.moved = true;
      setViewport((v) => ({ ...v, x: d.vx + dx, y: d.vy + dy }));
    } else if (d.kind === "table") {
      const dx = (e.clientX - d.sx) / vp.k;
      const dy = (e.clientY - d.sy) / vp.k;
      if (!d.moved && Math.hypot(dx, dy) * vp.k < 3) return;
      if (!d.moved) {
        p.onMoveStart();
        setDragging("table");
        p.onDragChange(true);
      }
      d.moved = true;
      const snap = (n: number) => (e.altKey ? n : Math.round(n / SNAP) * SNAP);
      p.onMove(d.id, snap(d.ox + dx), snap(d.oy + dy));
    } else {
      setLink({ from: d.from, to: world(e.clientX, e.clientY), target: targetAt(e.clientX, e.clientY) });
    }
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    drag.current = null;
    setDragging(null);
    if (!d) return;
    if (d.kind !== "link" && d.moved) p.onDragChange(false);
    if (d.kind === "pan" && !d.moved) p.onSelect(null);
    if (d.kind === "table" && d.moved) p.onMoveEnd();
    if (d.kind === "link") {
      setLink(null);
      const t = targetAt(e.clientX, e.clientY);
      if (t && !(t.table === d.table && t.column === d.column)) p.onLink(d.table, d.column, t.table, t.column ?? null);
    }
  };

  const onDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    // Con setPointerCapture el evento llega al <svg>, no a la tabla: hay que mirar qué hay bajo el cursor
    const el = document.elementFromPoint(e.clientX, e.clientY) ?? (e.target as Element);
    if (!e.currentTarget.contains(el)) return;
    const t = el.closest<SVGElement>("[data-table]");
    if (t) return p.onOpen({ kind: "table", id: t.dataset.table! });
    const rel = el.closest<SVGElement>("[data-rel]");
    if (rel) return p.onOpen({ kind: "relation", id: rel.dataset.rel! });
    const w = world(e.clientX, e.clientY);
    p.onCreateAt(w.x, w.y);
  };

  const g = 22 * vp.k;
  const selectedTable = selection?.kind === "table" ? selection.id : undefined;
  const sorted = [...edges].sort((a, b) => Number(active.rels.has(a.r.id)) - Number(active.rels.has(b.r.id)));

  return (
    <svg
      ref={svgRef}
      className={`absolute inset-0 size-full touch-none select-none ${dragging === "pan" ? "cursor-grabbing" : link ? "cursor-crosshair" : ""}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={() => !drag.current && setHover({})}
      onDoubleClick={onDoubleClick}
      role="application"
      aria-label="Lienzo del diagrama entidad-relación"
    >
      <defs>
        <pattern id={gridId} width={g} height={g} x={vp.x % g} y={vp.y % g} patternUnits="userSpaceOnUse">
          <circle cx={g / 2} cy={g / 2} r={Math.max(0.6, 1.1 * Math.min(1, vp.k))} className="fill-fg/[0.13]" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${gridId})`} data-export="skip" />

      <g data-viewport transform={`translate(${vp.x} ${vp.y}) scale(${vp.k})`}>
        {/* Relaciones */}
        {sorted.map(({ r, g: geo }) => {
          const on = active.rels.has(r.id);
          const dim = (active.dimming && !on) || (!!matches && !(matches.has(r.fromTable) && matches.has(r.toTable)));
          return <Edge key={r.id} id={r.id} g={geo} on={on} selected={selection?.kind === "relation" && selection.id === r.id} dim={dim} />;
        })}

        {/* Tablas */}
        {schema.tables.map((t) => {
          const dim = (active.dimming && !active.tables.has(t.id)) || (!!matches && !matches.has(t.id));
          const hi = t.columns.filter((c) => active.cols.has(c.id)).map((c) => c.id);
          return (
            <TableNode
              key={t.id}
              t={t}
              selected={selectedTable === t.id}
              dim={dim}
              matched={!!matches?.has(t.id)}
              hiKey={hi.join(",")}
              fkKey={[...fkColumnIds(schema, t.id)].join(",")}
              targetCol={link?.target?.table === t.id ? (link.target.column ?? "*") : undefined}
            />
          );
        })}

        {/* Relación en construcción */}
        {link && (
          <g data-export="skip" pointerEvents="none">
            <path
              d={`M${link.from.x} ${link.from.y} C ${link.from.x + 80} ${link.from.y}, ${link.to.x - 80} ${link.to.y}, ${link.to.x} ${link.to.y}`}
              fill="none"
              strokeWidth={2 / vp.k}
              strokeDasharray={`${6 / vp.k} ${5 / vp.k}`}
              className="stroke-accent"
            />
            <circle cx={link.to.x} cy={link.to.y} r={5 / vp.k} className="fill-accent" />
          </g>
        )}
      </g>
    </svg>
  );
}

// ── Tabla ────────────────────────────────────────────────────────────────
const TableNode = memo(function TableNode({
  t,
  selected,
  dim,
  matched,
  hiKey,
  fkKey,
  targetCol,
}: {
  t: Table;
  selected: boolean;
  dim: boolean;
  matched: boolean;
  hiKey: string;
  fkKey: string;
  targetCol?: string;
}) {
  const { w, h } = tableSize(t);
  const hi = new Set(hiKey ? hiKey.split(",") : []);
  const fks = new Set(fkKey ? fkKey.split(",") : []);
  const nameFont = FONT.name();
  return (
    <g transform={`translate(${t.x} ${t.y})`} data-table={t.id} className="group/t cursor-grab active:cursor-grabbing" style={{ opacity: dim ? 0.3 : 1, transition: "opacity 160ms" }}>
      <g className="er-enter">
        {(matched || targetCol === "*") && <rect x="-5" y="-5" width={w + 10} height={h + 10} rx="16" fill="none" pointerEvents="none" strokeWidth="2" strokeDasharray={matched ? "5 4" : undefined} className="stroke-accent" />}
        <rect width={w} height={h} rx="12" className="fill-ctp-base" style={{ filter: "drop-shadow(0 6px 14px rgb(0 0 0 / 0.14))" }} />
        <path d={`M0 12 a12 12 0 0 1 12 -12 h${w - 24} a12 12 0 0 1 12 12 v${HEAD_H - 12} h${-w} z`} fill={t.color} opacity="0.12" />
        <rect x="12" y={HEAD_H / 2 - 11} width="22" height="22" rx="7" fill={t.color} opacity="0.2" />
        <Icon name="table" x={16} y={HEAD_H / 2 - 7} width={14} height={14} className="" style={{ color: t.color }} />
        <text x="42" y={HEAD_H / 2 + 4.5} className="fill-ctp-text text-[13px] font-semibold">
          {t.name}
          <title>{[t.schema ? `${t.schema}.${t.name}` : t.name, t.comment].filter(Boolean).join("\n")}</title>
        </text>
        <text x={w - 12} y={HEAD_H / 2 + 4} textAnchor="end" className="fill-ctp-overlay1 text-[10.5px] tabular-nums">
          {t.columns.length}
        </text>
        <line x1="0" x2={w} y1={HEAD_H} y2={HEAD_H} className="stroke-fg/[0.08]" />

        {t.columns.map((c, i) => {
          const y = HEAD_H + i * ROW_H;
          const isHi = hi.has(c.id) || targetCol === c.id;
          const nameW = textWidth(c.name, nameFont);
          return (
            <g key={c.id} transform={`translate(0 ${y})`} data-col={c.id} data-table={t.id} className="group/row">
              <rect x="1" width={w - 2} height={ROW_H} className={`transition-colors ${isHi ? "fill-accent/15" : "fill-transparent group-hover/row:fill-fg/[0.045]"}`} />
              {c.pk ? (
                <Icon name="key" x={13} y={ROW_H / 2 - 7} width={14} height={14} className="" style={{ color: "#f59e0b" }} />
              ) : fks.has(c.id) ? (
                <Icon name="link" x={13} y={ROW_H / 2 - 7} width={14} height={14} className="" style={{ color: "var(--os-accent)" }} />
              ) : (
                <circle cx="20" cy={ROW_H / 2} r="2.5" className="fill-fg/25" />
              )}
              <text x="34" y={ROW_H / 2 + 4.5} className={`text-[12.5px] ${c.pk ? "font-semibold" : "font-medium"} ${isHi ? "fill-accent" : "fill-ctp-text"}`}>
                {c.name}
              </text>
              {c.unique && !c.pk && (
                <g transform={`translate(${34 + nameW + 6} ${ROW_H / 2 - 7})`}>
                  <rect width="20" height="14" rx="4" className="fill-fg/[0.07]" />
                  <text x="10" y="10" textAnchor="middle" className="fill-ctp-overlay1 text-[8.5px] font-bold">
                    UQ
                  </text>
                </g>
              )}
              <text x={w - 14} y={ROW_H / 2 + 4} textAnchor="end" className="fill-ctp-overlay1 font-mono text-[11px]">
                {c.type}
                {!c.notNull && !c.pk && <tspan className="fill-ctp-overlay0">?</tspan>}
              </text>
              <title>
                {[`${c.name} ${c.type}`, [c.pk && "PRIMARY KEY", c.notNull && !c.pk && "NOT NULL", c.unique && "UNIQUE", c.autoIncrement && "AUTO INCREMENT", c.default && `DEFAULT ${c.default}`].filter(Boolean).join(" · "), c.comment]
                  .filter(Boolean)
                  .join("\n")}
              </title>
              {/* Asa para crear relaciones */}
              <g data-handle data-table={t.id} data-col={c.id} data-export="skip" className="cursor-crosshair opacity-0 transition-opacity group-hover/t:opacity-100">
                <circle cx={w} cy={ROW_H / 2} r="10" fill="transparent" />
                <circle cx={w} cy={ROW_H / 2} r="4.5" strokeWidth="1.75" className="fill-ctp-base stroke-accent group-hover/row:fill-accent" />
              </g>
            </g>
          );
        })}
        {!t.columns.length && (
          <text x={w / 2} y={HEAD_H + ROW_H / 2 + 4} textAnchor="middle" className="fill-ctp-overlay0 text-[11.5px] italic">
            sin columnas
          </text>
        )}
        <rect width={w} height={h} rx="12" fill="none" pointerEvents="none" strokeWidth={selected ? 2 : 1} className={selected ? "stroke-accent" : "stroke-fg/[0.12]"} />
      </g>
    </g>
  );
});

// ── Relación ─────────────────────────────────────────────────────────────
const Edge = memo(function Edge({ id, g, on, selected, dim }: { id: string; g: EdgeGeom; on: boolean; selected: boolean; dim: boolean }) {
  const { a, b, dirA, dirB, one, optional } = g;
  const cls = on ? "stroke-accent" : "stroke-fg/30";
  const marks = [
    one ? `M${a.x + dirA * 11} ${a.y - 6} V${a.y + 6}` : `M${a.x} ${a.y - 7} L${a.x + dirA * 12} ${a.y} L${a.x} ${a.y + 7}`,
    `M${b.x + dirB * 8} ${b.y - 6} V${b.y + 6}`,
    optional ? "" : `M${b.x + dirB * 14} ${b.y - 6} V${b.y + 6}`,
  ].join(" ");
  return (
    <g data-rel={id} className="cursor-pointer" style={{ opacity: dim ? 0.2 : 1, transition: "opacity 160ms" }}>
      <path d={g.d} fill="none" stroke="transparent" strokeWidth="14" />
      <path d={g.d} fill="none" strokeWidth={selected ? 2.5 : on ? 2 : 1.5} className={`${cls} transition-[stroke]`} />
      {on && <path d={g.d} fill="none" strokeWidth="2.5" strokeDasharray="2 10" strokeLinecap="round" className="er-flow stroke-ctp-base" data-export="skip" />}
      <path d={marks} fill="none" strokeWidth={on ? 2 : 1.5} strokeLinecap="round" className={cls} />
      <circle cx={a.x + dirA * 21} cy={a.y} r="4" strokeWidth={on ? 2 : 1.5} className={`fill-ctp-mantle ${cls}`} />
      {optional && <circle cx={b.x + dirB * 18} cy={b.y} r="4" strokeWidth={on ? 2 : 1.5} className={`fill-ctp-mantle ${cls}`} />}
      {on && (
        <g transform={`translate(${g.mid.x} ${g.mid.y})`} className="animate-fade" data-export="skip">
          <rect x="-17" y="-10" width="34" height="20" rx="10" className="fill-accent" />
          <text y="4" textAnchor="middle" className="fill-white text-[10.5px] font-bold">
            {one ? "1:1" : "N:1"}
          </text>
        </g>
      )}
    </g>
  );
});

// ── Minimapa ─────────────────────────────────────────────────────────────
export function Minimap({ schema, viewport: vp, size, onCenter }: { schema: Schema; viewport: Viewport; size: { w: number; h: number }; onCenter: (x: number, y: number) => void }) {
  const W = 176;
  const H = 112;
  const bb = bounds(schema, tableSize);
  const down = useRef(false);
  if (!bb || !size.w) return null;
  const view = { x: -vp.x / vp.k, y: -vp.y / vp.k, w: size.w / vp.k, h: size.h / vp.k };
  const x0 = Math.min(bb.x, view.x) - 40;
  const y0 = Math.min(bb.y, view.y) - 40;
  const x1 = Math.max(bb.x + bb.w, view.x + view.w) + 40;
  const y1 = Math.max(bb.y + bb.h, view.y + view.h) + 40;
  const s = Math.min(W / (x1 - x0), H / (y1 - y0));
  const ox = (W - (x1 - x0) * s) / 2;
  const oy = (H - (y1 - y0) * s) / 2;
  const go = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onCenter((e.clientX - r.left - ox) / s + x0, (e.clientY - r.top - oy) / s + y0);
  };
  return (
    <svg
      width={W}
      height={H}
      className="cursor-pointer rounded-xl border border-[var(--win-line)] bg-ctp-base/90 shadow-lg backdrop-blur"
      onPointerDown={(e) => {
        down.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        go(e);
      }}
      onPointerMove={(e) => down.current && go(e)}
      onPointerUp={() => (down.current = false)}
      aria-label="Minimapa: haz clic para moverte"
    >
      {schema.tables.map((t) => {
        const { w, h } = tableSize(t);
        return <rect key={t.id} x={ox + (t.x - x0) * s} y={oy + (t.y - y0) * s} width={Math.max(2, w * s)} height={Math.max(2, h * s)} rx="2" fill={t.color} opacity="0.55" />;
      })}
      <rect x={ox + (view.x - x0) * s} y={oy + (view.y - y0) * s} width={view.w * s} height={view.h * s} rx="3" fill="none" strokeWidth="1.5" className="fill-accent/[0.06] stroke-accent" />
    </svg>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { notify } from "@/components/os/events";
import { Icon } from "@/components/ui/icons";
import { autoLayout, type Positions } from "@/lib/er/layout";
import { addRelation, bounds, EMPTY, freeName, newTable, removeTable, suggestRelations, TABLE_COLORS, tableById, type Dialect, type Schema } from "@/lib/er/model";
import { parseSql } from "@/lib/er/parse-sql";
import { SAMPLES } from "@/lib/er/samples";
import { ErCanvas, MAX_K, MIN_K, Minimap, type Selection, type Viewport } from "./canvas";
import { exportImage } from "./export-image";
import { refreshFonts, tableSize } from "./geometry";
import { Inspector } from "./inspector";
import { SidePanel, type PanelTab } from "./side-panel";
import { ToolButton } from "./ui";
import { useHistory } from "./use-history";

/**
 * Diagrama entidad-relación interactivo: pega SQL y se dibuja; mueve, edita,
 * relaciona y exporta. Todo vive en este navegador (localStorage).
 */

const STORE = "er-diagram-v1";
type Saved = { schema: Schema; sql: string; dialect: Dialect; viewport?: Viewport };

function load(): Saved | null {
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return null;
    const v = JSON.parse(raw) as Saved;
    return Array.isArray(v?.schema?.tables) ? v : null;
  } catch {
    return null;
  }
}

/** Ubica las tablas nuevas (x = NaN): todo con orden automático, o a la derecha de lo existente. */
function place(s: Schema): Schema {
  const fresh = s.tables.filter((t) => Number.isNaN(t.x));
  if (!fresh.length) return s;
  const placed = s.tables.filter((t) => !Number.isNaN(t.x));
  let pos: Positions;
  if (!placed.length) pos = autoLayout(s, tableSize);
  else {
    const bb = bounds({ tables: placed, relations: [] }, tableSize)!;
    const p = autoLayout(s, tableSize, new Set(fresh.map((t) => t.id)));
    pos = Object.fromEntries(Object.entries(p).map(([id, v]) => [id, { x: v.x + bb.x + bb.w + 160, y: v.y + bb.y }]));
  }
  return { ...s, tables: s.tables.map((t) => (pos[t.id] ? { ...t, ...pos[t.id] } : t)) };
}

function initial(): Saved {
  refreshFonts();
  const saved = load();
  if (saved) return saved;
  const sample = SAMPLES[0];
  return { schema: place(parseSql(sample.sql).schema), sql: sample.sql, dialect: "postgres" };
}

const ease = (t: number) => 1 - Math.pow(1 - t, 3);

export function ErApp() {
  const [boot] = useState(initial);
  const { state: schema, set, begin, end, undo, redo, canUndo, canRedo } = useHistory<Schema>(() => boot.schema);
  const [sql, setSql] = useState(boot.sql);
  const [dialect, setDialect] = useState<Dialect>(boot.dialect);
  const [viewport, setViewportState] = useState<Viewport>(boot.viewport ?? { x: 40, y: 40, k: 1 });
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [selection, setSelection] = useState<Selection>(null);
  const [panel, setPanel] = useState(() => window.innerWidth >= 900);
  const [panelTab, setPanelTab] = useState<PanelTab>("sql");
  const [search, setSearch] = useState("");
  const [focusName, setFocusName] = useState(0);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [, setFontsReady] = useState(0);
  const svgRef = useRef<SVGSVGElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const sqlRef = useRef<HTMLTextAreaElement>(null);
  const anim = useRef(0);
  const fitted = useRef(!!boot.viewport);

  const setViewport = useCallback((fn: (v: Viewport) => Viewport) => {
    cancelAnimationFrame(anim.current);
    setViewportState(fn);
  }, []);

  // Fuentes web: al cargar cambian los anchos medidos
  useEffect(() => {
    document.fonts?.ready.then(() => {
      refreshFonts();
      setFontsReady((n) => n + 1);
    });
  }, []);

  // Guardado automático
  useEffect(() => {
    const id = setTimeout(() => {
      try {
        localStorage.setItem(STORE, JSON.stringify({ schema, sql, dialect, viewport } satisfies Saved));
      } catch {}
    }, 400);
    return () => clearTimeout(id);
  }, [schema, sql, dialect, viewport]);

  // Si la selección desaparece (deshacer, borrar), se limpia
  const sel = selection && (selection.kind === "table" ? tableById(schema, selection.id) : schema.relations.find((r) => r.id === selection.id)) ? selection : null;

  // ── Cámara ─────────────────────────────────────────────────────────────
  const animateViewport = useCallback((to: Viewport, ms = 380) => {
    cancelAnimationFrame(anim.current);
    let from: Viewport | null = null;
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      const e = ease(p);
      setViewportState((v) => {
        from ??= v;
        return { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, k: from.k + (to.k - from.k) * e };
      });
      if (p < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  }, []);

  const fitTo = useCallback(
    (s: Schema, animate = true) => {
      const bb = bounds(s, tableSize);
      const el = svgRef.current;
      if (!bb || !el) return;
      const w = el.clientWidth;
      const h = el.clientHeight;
      const k = Math.min(MAX_K, Math.max(MIN_K, Math.min((w - 96) / bb.w, (h - 96) / bb.h, 1.1)));
      const to = { k, x: (w - bb.w * k) / 2 - bb.x * k, y: (h - bb.h * k) / 2 - bb.y * k };
      if (animate) animateViewport(to);
      else setViewportState(to);
    },
    [animateViewport],
  );

  useEffect(() => {
    if (!fitted.current && size.w) {
      fitted.current = true;
      fitTo(schema, false);
    }
  }, [size, schema, fitTo]);

  const focusTable = useCallback(
    (id: string) => {
      const t = tableById(schema, id);
      const el = svgRef.current;
      if (!t || !el) return;
      const { w, h } = tableSize(t);
      const k = Math.max(viewport.k, 0.85);
      // Centra en el espacio que deja libre el inspector
      const room = el.clientWidth - (el.clientWidth >= 720 ? 364 : 0);
      animateViewport({ k, x: room / 2 - (t.x + w / 2) * k, y: el.clientHeight / 2 - (t.y + h / 2) * k });
      setSelection({ kind: "table", id });
    },
    [schema, viewport.k, animateViewport],
  );

  /** Si el inspector tapa la tabla elegida, desplaza el lienzo para dejarla a la vista. */
  const revealTable = (id: string) => {
    const t = tableById(schema, id);
    const el = svgRef.current;
    if (!t || !el) return;
    const room = el.clientWidth - (el.clientWidth >= 720 ? 364 : 0);
    const right = viewport.x + (t.x + tableSize(t).w) * viewport.k;
    const left = viewport.x + t.x * viewport.k;
    if (right <= room - 16) return;
    const dx = Math.max(room - 24 - right, 24 - left);
    animateViewport({ ...viewport, x: viewport.x + dx }, 320);
  };

  const zoomBy = (f: number) => {
    const el = svgRef.current;
    if (!el) return;
    const cx = el.clientWidth / 2;
    const cy = el.clientHeight / 2;
    const k = Math.min(MAX_K, Math.max(MIN_K, viewport.k * f));
    animateViewport({ k, x: cx - ((cx - viewport.x) * k) / viewport.k, y: cy - ((cy - viewport.y) * k) / viewport.k }, 200);
  };

  // ── Acciones ───────────────────────────────────────────────────────────
  const select = useCallback(
    (s: Selection) => {
      end();
      setSelection(s);
    },
    [end],
  );

  const createTableAt = (x: number, y: number) => {
    const t = newTable(freeName("nueva_tabla", schema.tables.map((x) => x.name)), Math.round(x / 8) * 8, Math.round(y / 8) * 8, TABLE_COLORS[schema.tables.length % TABLE_COLORS.length], dialect);
    set((s) => ({ ...s, tables: [...s.tables, t] }));
    setSelection({ kind: "table", id: t.id });
    setFocusName((n) => n + 1);
  };

  const createTableCenter = () => {
    const el = svgRef.current;
    const w = el?.clientWidth ?? 800;
    const h = el?.clientHeight ?? 600;
    createTableAt((w / 2 - viewport.x) / viewport.k - 110, (h / 2 - viewport.y) / viewport.k - 60);
  };

  const animateTo = (pos: Positions, after?: (s: Schema) => void) => {
    const from = Object.fromEntries(schema.tables.map((t) => [t.id, { x: t.x, y: t.y }]));
    const final: Schema = { ...schema, tables: schema.tables.map((t) => (pos[t.id] ? { ...t, x: Math.round(pos[t.id].x), y: Math.round(pos[t.id].y) } : t)) };
    begin();
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / 480);
      const e = ease(p);
      set((s) => ({ ...s, tables: s.tables.map((t) => (pos[t.id] && from[t.id] ? { ...t, x: from[t.id].x + (pos[t.id].x - from[t.id].x) * e, y: from[t.id].y + (pos[t.id].y - from[t.id].y) * e } : t)) }));
      if (p < 1) requestAnimationFrame(step);
      else {
        set((s) => ({ ...s, tables: s.tables.map((t) => (pos[t.id] ? { ...t, x: Math.round(pos[t.id].x), y: Math.round(pos[t.id].y) } : t)) }));
        end();
        after?.(final);
      }
    };
    requestAnimationFrame(step);
  };

  const arrange = () => {
    if (!schema.tables.length) return;
    animateTo(autoLayout(schema, tableSize), (s) => fitTo(s));
  };

  const apply = (text: string, mode: "replace" | "merge") => {
    const res = parseSql(text);
    if (!res.schema.tables.length) return notify("No encontré tablas en el SQL");
    const old = new Map(schema.tables.map((t) => [t.name.toLowerCase(), t]));
    let tables = res.schema.tables.map((t) => {
      const o = old.get(t.name.toLowerCase());
      return o ? { ...t, x: o.x, y: o.y, color: o.color } : t;
    });
    let relations = res.schema.relations;
    if (mode === "merge") {
      const names = new Set(tables.map((t) => t.name.toLowerCase()));
      const kept = schema.tables.filter((t) => !names.has(t.name.toLowerCase()));
      const keptIds = new Set(kept.map((t) => t.id));
      tables = [...kept, ...tables];
      relations = [...schema.relations.filter((r) => keptIds.has(r.fromTable) && keptIds.has(r.toTable)), ...relations];
    }
    const next = place({ tables, relations });
    set(() => next);
    setSelection(null);
    requestAnimationFrame(() => fitTo(next));
    const w = res.warnings.length;
    notify(`Diagrama: ${res.schema.tables.length} tablas y ${res.schema.relations.length} relaciones${w ? ` · ${w} aviso${w > 1 ? "s" : ""}` : ""}`);
  };

  const loadSample = (id: string) => {
    const s = SAMPLES.find((x) => x.id === id);
    if (!s) return;
    setSql(s.sql);
    const next = place(parseSql(s.sql).schema);
    set(() => next);
    setSelection(null);
    requestAnimationFrame(() => fitTo(next));
    notify(`Ejemplo cargado: ${s.name}`);
  };

  const openFile = async (f: File) => {
    const text = await f.text();
    if (/\.json$/i.test(f.name) || text.trimStart().startsWith("{")) {
      try {
        const data = JSON.parse(text);
        const s: Schema = data?.schema ?? data;
        if (!Array.isArray(s?.tables) || !Array.isArray(s?.relations)) throw new Error();
        if (data?.dialect) setDialect(data.dialect);
        set(() => s);
        requestAnimationFrame(() => fitTo(s));
        return notify(`Diagrama abierto: ${s.tables.length} tablas`);
      } catch {
        return notify("Ese JSON no es un diagrama de toolbox");
      }
    }
    setSql(text);
    setPanel(true);
    setPanelTab("sql");
    apply(text, "replace");
  };

  const link = (fromTable: string, fromCol: string, toTable: string, toCol: string | null) => {
    const target = tableById(schema, toTable);
    const col = toCol ?? target?.columns.find((c) => c.pk)?.id;
    if (!col) return notify(`“${target?.name}” no tiene llave primaria: suelta sobre una columna concreta`);
    const r = addRelation(schema, fromTable, fromCol, toTable, col);
    if (!r.id) return notify("Esa columna ya tiene una relación");
    set(() => r.schema);
    setSelection({ kind: "relation", id: r.id });
    notify("Relación creada");
  };

  const suggestions = useMemo(() => suggestRelations(schema), [schema]);
  const applySuggestions = () => {
    let s = schema;
    for (const x of suggestions) s = addRelation(s, x.fromTable, x.fromColumn, x.toTable, x.toColumn).schema;
    set(() => s);
    setSuggestOpen(false);
    notify(`${suggestions.length} relaciones agregadas`);
  };

  const removeSelection = () => {
    if (!sel) return;
    if (sel.kind === "table") set((s) => removeTable(s, sel.id));
    else set((s) => ({ ...s, relations: s.relations.filter((r) => r.id !== sel.id) }));
    setSelection(null);
  };

  const clearAll = () => {
    if (!schema.tables.length) return;
    set(() => EMPTY);
    setSelection(null);
    notify("Diagrama vacío · ⌘Z para deshacer");
  };

  const doExport = async (f: "png" | "svg") => {
    if (!svgRef.current) return;
    setSelection(null);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    await exportImage(svgRef.current, schema, f, "diagrama-er");
  };

  // ── Teclado ────────────────────────────────────────────────────────────
  const onKeyDown = (e: React.KeyboardEvent) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    const mod = e.metaKey || e.ctrlKey;
    const k = e.key.toLowerCase();
    if (mod && k === "z") {
      e.preventDefault();
      end();
      if (e.shiftKey) redo();
      else undo();
    } else if (mod && k === "y") {
      e.preventDefault();
      redo();
    } else if (mod && k === "f") {
      e.preventDefault();
      document.getElementById("er-search")?.focus();
    } else if (mod) return;
    else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      removeSelection();
    } else if (e.key === "Escape") {
      setSelection(null);
      setSuggestOpen(false);
    } else if (k === "n") createTableCenter();
    else if (k === "f") fitTo(schema);
    else if (k === "l") arrange();
    else if (e.key === "+" || e.key === "=") zoomBy(1.25);
    else if (e.key === "-") zoomBy(0.8);
    else if (e.key === "0") animateViewport({ ...viewport, k: 1 });
    else if (sel?.kind === "table" && e.key.startsWith("Arrow")) {
      e.preventDefault();
      const d = e.shiftKey ? 40 : 8;
      const [dx, dy] = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key] ?? [0, 0];
      set((s) => ({ ...s, tables: s.tables.map((t) => (t.id === sel.id ? { ...t, x: t.x + dx, y: t.y + dy } : t)) }));
    }
  };

  const cols = schema.tables.reduce((a, t) => a + t.columns.length, 0);
  const api = { schema, dialect, set, begin, end, onSelect: select, onFocusTable: focusTable };

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onPointerDown={(e) => {
        const tag = (e.target as HTMLElement).tagName;
        if (!["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(tag) && !(e.target as HTMLElement).closest("aside")) rootRef.current?.focus({ preventScroll: true });
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const f = e.dataTransfer.files[0];
        if (f) openFile(f);
      }}
      className="absolute inset-0 flex flex-col overflow-hidden bg-ctp-base outline-none"
    >
      {/* Barra de herramientas */}
      <div className="flex h-12 shrink-0 items-center gap-1 border-b border-[var(--win-line)] bg-ctp-base px-2">
        <ToolButton icon="sidebar" label="Panel" onClick={() => setPanel((v) => !v)} active={panel} />
        <span className="mx-1 h-5 w-px bg-fg/10" />
        <ToolButton icon="plus" label="Tabla" showLabel onClick={createTableCenter} kbd="N" />
        <ToolButton icon="layout" label="Ordenar" showLabel onClick={arrange} disabled={!schema.tables.length} kbd="L" />
        <div className="relative">
          <ToolButton icon="sparkle" label="Sugerir relaciones" showLabel onClick={() => setSuggestOpen((v) => !v)} disabled={!suggestions.length} badge={suggestions.length} active={suggestOpen} />
          {suggestOpen && suggestions.length > 0 && (
            <div className="absolute top-10 left-0 z-40 w-80 animate-drop rounded-2xl border border-[var(--win-line)] bg-ctp-base p-3 shadow-2xl">
              <p className="text-[12.5px] font-semibold">Relaciones por convención de nombres</p>
              <p className="mt-0.5 mb-2 text-[11.5px] leading-snug text-ctp-overlay1">Columnas como cliente_id o id_cliente que apuntan a una tabla existente pero no tienen FK declarada.</p>
              <ul className="mb-3 max-h-56 space-y-0.5 overflow-y-auto">
                {suggestions.map((x) => {
                  const ft = tableById(schema, x.fromTable)!;
                  const tt = tableById(schema, x.toTable)!;
                  return (
                    <li key={x.key} className="flex items-center gap-1.5 rounded-lg bg-fg/[0.04] px-2 py-1.5 font-mono text-[11px]">
                      <span className="truncate">
                        {ft.name}.{ft.columns.find((c) => c.id === x.fromColumn)?.name}
                      </span>
                      <span className="text-accent">→</span>
                      <span className="truncate">
                        {tt.name}.{tt.columns.find((c) => c.id === x.toColumn)?.name}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <button type="button" onClick={applySuggestions} className="h-8 w-full rounded-lg bg-accent text-[12.5px] font-semibold text-white transition hover:brightness-110 active:scale-[0.98]">
                Agregar {suggestions.length} relaciones
              </button>
            </div>
          )}
        </div>
        <span className="mx-1 h-5 w-px bg-fg/10" />
        <ToolButton
          icon="undo"
          label="Deshacer"
          onClick={() => {
            end();
            undo();
          }}
          disabled={!canUndo}
          kbd="⌘Z"
        />
        <ToolButton
          icon="redo"
          label="Rehacer"
          onClick={() => {
            end();
            redo();
          }}
          disabled={!canRedo}
          kbd="⇧⌘Z"
        />
        <ToolButton icon="trash" label="Vaciar diagrama" onClick={clearAll} disabled={!schema.tables.length} />

        <div className="relative ml-auto hidden min-w-0 items-center @xl:flex">
          <Icon name="search" className="pointer-events-none absolute left-2.5 size-3.5 text-ctp-overlay1" />
          <input
            id="er-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Escape") setSearch("");
              if (e.key === "Enter") {
                const q = search.trim().toLowerCase();
                const t = schema.tables.find((t) => t.name.toLowerCase().includes(q)) ?? schema.tables.find((t) => t.columns.some((c) => c.name.toLowerCase().includes(q)));
                if (t) focusTable(t.id);
              }
            }}
            placeholder="Buscar tabla o columna"
            className="h-8 w-36 rounded-lg border border-fg/[0.08] bg-ctp-mantle pr-2 pl-7 text-[12.5px] outline-none transition-all placeholder:text-ctp-overlay0 focus:w-52 focus:border-accent @3xl:w-44"
          />
        </div>
        <span className="ml-auto @xl:hidden" />
        <ToolButton
          icon="download"
          label="Exportar"
          showLabel
          onClick={() => {
            setPanel(true);
            setPanelTab("exportar");
          }}
          active={panel && panelTab === "exportar"}
        />
      </div>

      <div className="relative flex min-h-0 flex-1">
        {panel && (
          <SidePanel
            tab={panelTab}
            setTab={setPanelTab}
            schema={schema}
            sql={sql}
            setSql={setSql}
            dialect={dialect}
            setDialect={setDialect}
            onApply={apply}
            onLoadSample={loadSample}
            onFocusTable={focusTable}
            onSelectRelation={(id) => select({ kind: "relation", id })}
            onExportImage={doExport}
            onOpenFile={openFile}
            onClose={() => setPanel(false)}
            sqlRef={sqlRef}
          />
        )}

        {/* Lienzo */}
        <div className="relative min-w-0 flex-1 overflow-hidden bg-ctp-mantle">
          <ErCanvas
            schema={schema}
            viewport={viewport}
            setViewport={setViewport}
            selection={sel}
            onSelect={select}
            onMoveStart={begin}
            onMove={(id, x, y) => set((s) => ({ ...s, tables: s.tables.map((t) => (t.id === id ? { ...t, x, y } : t)) }))}
            onMoveEnd={end}
            onLink={link}
            onCreateAt={createTableAt}
            onOpen={(id) => {
              setSelection({ kind: "table", id });
              setFocusName((n) => n + 1);
            }}
            onTableClick={revealTable}
            search={search}
            svgRef={svgRef}
            onSize={setSize}
          />

          {!schema.tables.length && <EmptyState onSql={() => {
                setPanel(true);
                setPanelTab("sql");
                setTimeout(() => sqlRef.current?.focus(), 50);
              }} onSample={() => loadSample("tienda")} onTable={createTableCenter} />}

          {/* Minimapa y zoom */}
          <div className="pointer-events-none absolute right-3 bottom-3 left-3 flex items-end justify-between gap-3">
            <div className="pointer-events-auto hidden @2xl:block">
              <Minimap
                schema={schema}
                viewport={viewport}
                size={size}
                onCenter={(x, y) => setViewport((v) => ({ ...v, x: size.w / 2 - x * v.k, y: size.h / 2 - y * v.k }))}
              />
            </div>
            <div className={`pointer-events-auto ml-auto flex items-center gap-0.5 rounded-xl border border-[var(--win-line)] bg-ctp-base/90 p-1 shadow-lg backdrop-blur transition-[margin] ${sel ? "@3xl:mr-[352px]" : ""}`}>
              <ToolButton icon="minus" label="Alejar" onClick={() => zoomBy(0.8)} kbd="-" />
              <button
                type="button"
                onClick={() => animateViewport({ ...viewport, k: 1 })}
                title="Zoom al 100% (0)"
                className="h-8 min-w-12 rounded-lg px-1.5 text-[11.5px] font-semibold text-ctp-subtext1 tabular-nums hover:bg-fg/[0.06]"
              >
                {Math.round(viewport.k * 100)}%
              </button>
              <ToolButton icon="plus" label="Acercar" onClick={() => zoomBy(1.25)} kbd="+" />
              <span className="mx-0.5 h-5 w-px bg-fg/10" />
              <ToolButton icon="fit" label="Ajustar a la pantalla" onClick={() => fitTo(schema)} kbd="F" />
            </div>
          </div>

          <Inspector api={api} selection={sel} focusName={focusName} onClose={() => select(null)} />
        </div>
      </div>

      {/* Barra de estado */}
      <div className="flex h-7 shrink-0 items-center gap-3 border-t border-[var(--win-line)] bg-ctp-base px-3 text-[11px] text-ctp-overlay1">
        <span className="tabular-nums">
          {schema.tables.length} tablas · {cols} columnas · {schema.relations.length} relaciones
        </span>
        <span className="ml-auto hidden truncate @3xl:inline">Doble clic: nueva tabla · Arrastra ● de una columna a otra para relacionarlas · Rueda: mover · ⌘ + rueda: zoom · Supr: borrar</span>
      </div>
    </div>
  );
}

function EmptyState({ onSql, onSample, onTable }: { onSql: () => void; onSample: () => void; onTable: () => void }) {
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center p-6">
      <div className="pointer-events-auto max-w-sm animate-rise rounded-3xl border border-[var(--win-line)] bg-ctp-base/95 p-7 text-center shadow-2xl backdrop-blur">
        <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-accent/10 text-accent">
          <Icon name="diagram" className="size-7" />
        </div>
        <h3 className="mt-4 text-[17px] font-semibold tracking-tight">Dibuja tu base de datos</h3>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ctp-subtext1">Pega tus CREATE TABLE, suelta un archivo .sql aquí o empieza desde cero. Las relaciones se dibujan solas.</p>
        <div className="mt-5 grid gap-2">
          <button type="button" onClick={onSql} className="h-10 rounded-xl bg-accent text-[13px] font-semibold text-white transition hover:brightness-110 active:scale-[0.98]">
            Pegar SQL
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={onSample} className="h-9 rounded-xl bg-fg/[0.06] text-[12.5px] font-medium transition hover:bg-fg/[0.1]">
              Ver un ejemplo
            </button>
            <button type="button" onClick={onTable} className="h-9 rounded-xl bg-fg/[0.06] text-[12.5px] font-medium transition hover:bg-fg/[0.1]">
              Crear tabla
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

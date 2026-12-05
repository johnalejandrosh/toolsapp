"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { notify } from "@/components/os/events";
import { Icon } from "@/components/ui/icons";
import { autoLayout, type Positions } from "@/lib/er/layout";
import { addRelation, bounds, duplicateTable, EMPTY, freeName, newTable, relationLabel, removeTable, suggestRelations, TABLE_COLORS, tableById, type Dialect, type Schema } from "@/lib/er/model";
import { toSql } from "@/lib/er/generate";
import { parseSql } from "@/lib/er/parse-sql";
import { SAMPLES } from "@/lib/er/samples";
import { AiPanel, type AiMessage } from "./ai-panel";
import { ErCanvas, MAX_K, MIN_K, Minimap, type Selection, type Viewport } from "./canvas";
import { DataSim } from "./data-sim";
import { exportImage } from "./export-image";
import { edgeGeometry, refreshFonts, tableSize } from "./geometry";
import { Inspector } from "./inspector";
import { AppSim, type SimCache } from "./app-sim/app-sim";
import { Learning } from "./learning/learning";
import { EMPTY_MODEL, loadIndex, modelKey, ModelMenu, newModelId, NewModelDialog, saveIndex, seedModel, uniqueName, type ModelMeta, type NewModelChoice } from "./models";
import { SidePanel, type PanelTab } from "./side-panel";
import { ToolButton } from "./ui";
import { useHistory } from "./use-history";

/**
 * Diagrama entidad-relación interactivo: pega SQL y se dibuja; mueve, edita,
 * relaciona y exporta. Todo vive en este navegador (localStorage).
 */

const UI_STORE = "er-ui-v1";
type Ui = { panel: boolean; minimap: boolean };
const loadUi = (): Ui => {
  try {
    return { panel: false, minimap: false, ...JSON.parse(localStorage.getItem(UI_STORE) ?? "{}") };
  } catch {
    return { panel: false, minimap: false };
  }
};
type Saved = { schema: Schema; sql: string; dialect: Dialect; viewport?: Viewport };

function load(key: string): Saved | null {
  try {
    const raw = localStorage.getItem(key);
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

function initial(key: string): Saved {
  refreshFonts();
  const saved = load(key);
  if (saved) return saved;
  const sample = SAMPLES[0];
  return { schema: place(parseSql(sample.sql).schema), sql: sample.sql, dialect: "postgres" };
}

const ease = (t: number) => 1 - Math.pow(1 - t, 3);

type EditorProps = {
  storeKey: string;
  modelName: string;
  modelBar: ReactNode;
  startAi?: boolean;
  onSaved: (tables: number, touched: boolean) => void;
  onNewModel: () => void;
  onOpenAsModel: (sql: string, name: string) => void;
};

/** Varios modelos: cada uno se edita con su propio historial (se remonta al cambiar). */
export function ErApp() {
  const [ix, setIx] = useState(loadIndex);
  const [creating, setCreating] = useState(false);
  const [startAi, setStartAi] = useState<string | null>(null);
  const active = ix.models.find((m) => m.id === ix.active)!;

  useEffect(() => saveIndex(ix), [ix]);

  const update = (fn: (models: ModelMeta[]) => ModelMeta[], activeId?: string) => setIx((v) => ({ active: activeId ?? v.active, models: fn(v.models) }));
  const add = (name: string, data: ReturnType<typeof EMPTY_MODEL>, ai = false) => {
    const id = newModelId();
    seedModel(id, data);
    update((ms) => [...ms, { id, name: uniqueName(ms, name), tables: data.schema.tables.length, updated: Date.now() }], id);
    setStartAi(ai ? id : null);
    return id;
  };
  const dialectOf = (id: string) => load(modelKey(id))?.dialect ?? "postgres";

  const create = (c: NewModelChoice) => {
    setCreating(false);
    const sample = c.start === "sample" ? SAMPLES.find((s) => s.id === c.sample) : null;
    if (sample) add(c.name, { schema: place(parseSql(sample.sql).schema), sql: sample.sql, dialect: c.dialect });
    else add(c.name, EMPTY_MODEL(c.dialect), c.start === "ai");
    notify(`Modelo “${c.name}” creado`);
  };

  const duplicate = (id: string) => {
    const m = ix.models.find((x) => x.id === id);
    const data = load(modelKey(id));
    if (!m || !data) return;
    add(`${m.name} (copia)`, { schema: data.schema, sql: data.sql, dialect: data.dialect });
    notify(`Copia de “${m.name}” creada`);
  };

  const remove = (id: string) => {
    if (ix.models.length < 2) return;
    const m = ix.models.find((x) => x.id === id);
    // Después de desmontar el editor (que guarda al salir) se borran sus datos
    setTimeout(() => {
      try {
        localStorage.removeItem(modelKey(id));
      } catch {}
    }, 50);
    setStartAi(null);
    const rest = ix.models.filter((x) => x.id !== id);
    const next = id === ix.active ? [...rest].sort((a, b) => b.updated - a.updated)[0].id : ix.active;
    update(() => rest, next);
    notify(`Modelo “${m?.name}” eliminado`);
  };

  return (
    <>
      <ErEditor
        key={active.id}
        storeKey={modelKey(active.id)}
        modelName={active.name}
        startAi={startAi === active.id}
        onSaved={(tables, touched) => update((ms) => ms.map((m) => (m.id === active.id ? { ...m, tables, updated: touched ? Date.now() : m.updated } : m)))}
        onNewModel={() => setCreating(true)}
        onOpenAsModel={(sql, name) => {
          add(name, { schema: place(parseSql(sql).schema), sql, dialect: dialectOf(active.id) });
          setTimeout(() => notify(`Modelo “${name}” creado · el tuyo sigue en el selector`), 600);
        }}
        modelBar={
          <ModelMenu
            models={ix.models}
            active={active.id}
            onOpen={(id) => {
              setStartAi(null);
              update((ms) => ms, id);
            }}
            onNew={() => setCreating(true)}
            onRename={(id, name) => update((ms) => ms.map((m) => (m.id === id ? { ...m, name: uniqueName(ms.filter((x) => x.id !== id), name) } : m)))}
            onDuplicate={duplicate}
            onDelete={remove}
          />
        }
      />
      {creating && <NewModelDialog models={ix.models} dialect={dialectOf(active.id)} onCreate={create} onClose={() => setCreating(false)} />}
    </>
  );
}

function ErEditor({ storeKey, modelName, modelBar, startAi, onSaved, onNewModel, onOpenAsModel }: EditorProps) {
  const [boot] = useState(() => initial(storeKey));
  const { state: schema, set, begin, end, undo, redo, canUndo, canRedo } = useHistory<Schema>(() => boot.schema);
  const [sql, setSql] = useState(boot.sql);
  const [dialect, setDialect] = useState<Dialect>(boot.dialect);
  const [viewport, setViewportState] = useState<Viewport>(boot.viewport ?? { x: 40, y: 40, k: 1 });
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [selection, setSelection] = useState<Selection>(null);
  const [ui, setUi] = useState(loadUi);
  const panel = ui.panel;
  const setPanel = useCallback((v: boolean | ((p: boolean) => boolean)) => setUi((u) => ({ ...u, panel: typeof v === "function" ? v(u.panel) : v })), []);
  // Las propiedades solo se abren cuando el usuario las pide (doble clic, Enter o “Editar”)
  const [inspector, setInspector] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [help, setHelp] = useState(false);
  const [sim, setSim] = useState(false);
  const [learn, setLearn] = useState(false);
  // Los datos de la app simulada se conservan al cerrarla y volver a abrirla
  const [appSim, setAppSim] = useState<{ cache: SimCache | null } | null>(null);
  const simCache = useRef<SimCache | null>(null);
  const keepSim = useCallback((c: SimCache) => {
    simCache.current = c;
  }, []);
  const openSim = () => schema.tables.length && setAppSim({ cache: simCache.current });
  const [panelTab, setPanelTab] = useState<PanelTab>("sql");
  const [search, setSearch] = useState("");
  const [focusName, setFocusName] = useState(0);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [ai, setAi] = useState(!!startAi);
  const [aiMessages, setAiMessages] = useState<AiMessage[]>([]);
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

  useEffect(() => {
    try {
      localStorage.setItem(UI_STORE, JSON.stringify(ui));
    } catch {}
  }, [ui]);

  // Guardado automático
  useEffect(() => {
    const id = setTimeout(() => {
      try {
        localStorage.setItem(storeKey, JSON.stringify({ schema, sql, dialect, viewport } satisfies Saved));
      } catch {}
    }, 400);
    return () => clearTimeout(id);
  }, [storeKey, schema, sql, dialect, viewport]);

  // Al cambiar de modelo se guarda al instante lo último que no alcanzó el temporizador
  const latest = useRef<Saved>({ schema, sql, dialect, viewport });
  useEffect(() => {
    latest.current = { schema, sql, dialect, viewport };
  });
  useEffect(
    () => () => {
      try {
        localStorage.setItem(storeKey, JSON.stringify(latest.current));
      } catch {}
    },
    [storeKey],
  );

  // Resumen del modelo en el selector (solo cuando cambia el contenido, no la cámara)
  const savedOnce = useRef(false);
  const onSavedRef = useRef(onSaved);
  useEffect(() => {
    onSavedRef.current = onSaved;
  });
  useEffect(() => {
    // La primera vez solo corrige el conteo de tablas, sin marcarlo como editado
    const touched = savedOnce.current;
    savedOnce.current = true;
    const id = setTimeout(() => onSavedRef.current(schema.tables.length, touched), touched ? 600 : 0);
    return () => clearTimeout(id);
  }, [schema, sql, dialect]);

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
      // Centra en el espacio que deja libre el inspector (si está abierto)
      const room = el.clientWidth - (el.clientWidth >= 720 ? 364 : 0);
      const room2 = inspector ? room : el.clientWidth;
      animateViewport({ k, x: room2 / 2 - (t.x + w / 2) * k, y: el.clientHeight / 2 - (t.y + h / 2) * k });
      setSelection({ kind: "table", id });
    },
    [schema, viewport.k, animateViewport, inspector],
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
      if (!s) setInspector(false);
    },
    [end],
  );

  const openInspector = (s: Selection) => {
    if (!s) return;
    end();
    setSelection(s);
    setInspector(true);
    setAi(false);
    setSuggestOpen(false);
    setHelp(false);
    if (s.kind === "table") revealTable(s.id);
    // El botón "Editar" desaparece al abrir: sin esto el foco cae en <body> y se pierden los atajos
    rootRef.current?.focus({ preventScroll: true });
  };

  const createTableAt = (x: number, y: number) => {
    const t = newTable(freeName("nueva_tabla", schema.tables.map((x) => x.name)), Math.round(x / 8) * 8, Math.round(y / 8) * 8, TABLE_COLORS[schema.tables.length % TABLE_COLORS.length], dialect);
    set((s) => ({ ...s, tables: [...s.tables, t] }));
    setSelection({ kind: "table", id: t.id });
    setInspector(true);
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

  /** Aplica el SQL completo que devolvió la IA: conserva posición, color y comentarios por nombre de tabla. */
  const applyAi = (text: string) => {
    const res = parseSql(text);
    if (!res.schema.tables.length) return false;
    const old = new Map(schema.tables.map((t) => [t.name.toLowerCase(), t]));
    // SQLite y SQL Server no escriben comentarios en el SQL: se recuperan del diagrama anterior
    const keepComments = dialect === "sqlite" || dialect === "sqlserver";
    const tables = res.schema.tables.map((t) => {
      const o = old.get(t.name.toLowerCase());
      if (!o) return t;
      const cols = keepComments ? new Map(o.columns.map((c) => [c.name.toLowerCase(), c.comment])) : null;
      return {
        ...t,
        x: o.x,
        y: o.y,
        color: o.color,
        comment: t.comment ?? (keepComments ? o.comment : undefined),
        columns: cols ? t.columns.map((c) => (c.comment ? c : { ...c, comment: cols.get(c.name.toLowerCase()) })) : t.columns,
      };
    });
    const next = place({ tables, relations: res.schema.relations });
    end();
    set(() => next);
    setSql(text);
    setSelection(null);
    setInspector(false);
    requestAnimationFrame(() => fitTo(next));
    return true;
  };

  const toggleAi = () => {
    setAi((v) => !v);
    setInspector(false);
    setSuggestOpen(false);
    setHelp(false);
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
    const l = relationLabel(r.schema, r.schema.relations.find((x) => x.id === r.id)!);
    notify(`Relación creada: ${l.from} → ${l.to}`);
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
    setInspector(false);
  };

  const duplicateSelected = () => {
    if (sel?.kind !== "table") return;
    const r = duplicateTable(schema, sel.id);
    if (!r.id) return;
    set(() => r.schema);
    setSelection({ kind: "table", id: r.id });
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
    } else if (mod && k === "d") {
      e.preventDefault();
      duplicateSelected();
    } else if (mod) return;
    else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      removeSelection();
    } else if (e.key === "Escape") {
      if (suggestOpen || help) {
        setSuggestOpen(false);
        setHelp(false);
      } else if (ai) setAi(false);
      else if (inspector) setInspector(false);
      else setSelection(null);
    } else if (e.key === "Enter" && sel) {
      e.preventDefault();
      openInspector(sel);
    } else if (k === "n" && e.shiftKey) {
      e.preventDefault(); // que la “N” no se escriba en el nombre del diálogo
      onNewModel();
    }
    else if (k === "n") createTableCenter();
    else if (k === "i") toggleAi();
    else if (k === "d" && schema.tables.length) setSim(true);
    else if (k === "e") setLearn(true);
    else if (k === "a") openSim();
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

  const api = { schema, dialect, set, begin, end, onSelect: select, onFocusTable: focusTable };
  const showInspector = inspector && !!sel;
  const showAi = ai && !showInspector;

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onPointerDown={(e) => {
        const el = e.target as HTMLElement;
        if (!["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(el.tagName) && !el.closest("aside")) rootRef.current?.focus({ preventScroll: true });
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const f = e.dataTransfer.files[0];
        if (f) openFile(f);
      }}
      className="absolute inset-0 flex flex-col overflow-hidden bg-ctp-base outline-none"
    >
      {/* Barra de herramientas: solo lo esencial */}
      <div className="flex h-11 shrink-0 items-center gap-0.5 border-b border-[var(--win-line)] bg-ctp-base px-2">
        <ToolButton icon="sidebar" label="SQL y exportar" onClick={() => setPanel((v) => !v)} active={panel} />
        <span className="mx-1.5 h-4 w-px bg-fg/10" />
        {modelBar}
        <span className="mx-1.5 h-4 w-px bg-fg/10" />
        <ToolButton icon="plus" label="Tabla" showLabel onClick={createTableCenter} kbd="N" />
        <ToolButton icon="layout" label="Ordenar automáticamente" onClick={arrange} disabled={!schema.tables.length} kbd="L" />
        <ToolButton icon="sparkle" label="Asistente IA" showLabel onClick={toggleAi} active={showAi} kbd="I" />
        <ToolButton icon="dice" label="Simular datos" showLabel onClick={() => setSim(true)} disabled={!schema.tables.length} kbd="D" />
        <ToolButton icon="play" label="Probar como app" showLabel onClick={openSim} disabled={!schema.tables.length} kbd="A" />
        <ToolButton icon="book" label="Learning" showLabel onClick={() => setLearn(true)} kbd="E" />
        {suggestions.length > 0 && (
          <div className="relative">
            <ToolButton icon="link" label="Sugerir relaciones" onClick={() => setSuggestOpen((v) => !v)} badge={suggestions.length} active={suggestOpen} />
            {suggestOpen && (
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
        )}
        <span className="mx-1.5 h-4 w-px bg-fg/10" />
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
            placeholder="Buscar"
            className="h-8 w-28 rounded-lg bg-fg/[0.05] pr-2 pl-7 text-[12.5px] outline-none transition-all placeholder:text-ctp-overlay0 focus:w-52 focus:bg-fg/[0.08]"
          />
        </div>
        <span className="ml-auto @xl:hidden" />
        <ToolButton
          icon="download"
          label="Exportar"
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
            onClear={clearAll}
            onSimulate={() => setSim(true)}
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
            onOpen={openInspector}
            onDragChange={setDragging}
            search={search}
            svgRef={svgRef}
            onSize={setSize}
          />

          {!showInspector && !dragging && sel && (
            <SelectionBar
              schema={schema}
              sel={sel}
              viewport={viewport}
              onEdit={() => openInspector(sel)}
              onDuplicate={duplicateSelected}
              onDelete={removeSelection}
            />
          )}

          {!schema.tables.length && !showAi && (
            <EmptyState
              onAi={() => setAi(true)}
              onSql={() => {
                setPanel(true);
                setPanelTab("sql");
                setTimeout(() => sqlRef.current?.focus(), 50);
              }}
              onSample={() => loadSample("tienda")}
              onTable={createTableCenter}
            />
          )}

          {/* Esquina inferior: conteo, minimapa opcional, ayuda y zoom */}
          <div className="pointer-events-none absolute right-3 bottom-3 left-3 flex items-end justify-between gap-3">
            <div className="pointer-events-auto flex flex-col items-start gap-2">
              {ui.minimap && (
                <div className="hidden animate-fade @2xl:block">
                  <Minimap
                    schema={schema}
                    viewport={viewport}
                    size={size}
                    onCenter={(x, y) => setViewport((v) => ({ ...v, x: size.w / 2 - x * v.k, y: size.h / 2 - y * v.k }))}
                  />
                </div>
              )}
              {schema.tables.length > 0 && (
                <span className="rounded-full bg-ctp-base/80 px-2.5 py-1 text-[11px] text-ctp-overlay1 tabular-nums shadow-sm backdrop-blur">
                  {schema.tables.length} tablas · {schema.relations.length} relaciones
                </span>
              )}
            </div>
            <div className={`pointer-events-auto relative ml-auto flex items-center gap-0.5 rounded-xl border border-[var(--win-line)] bg-ctp-base/90 p-0.5 shadow-lg backdrop-blur transition-[margin] ${showInspector ? "@3xl:mr-[352px]" : showAi ? "@3xl:mr-[372px]" : ""}`}>
              <ToolButton icon="minus" label="Alejar" onClick={() => zoomBy(0.8)} kbd="-" />
              <button type="button" onClick={() => animateViewport({ ...viewport, k: 1 })} title="Zoom al 100% (0)" className="h-8 min-w-11 rounded-lg px-1 text-[11.5px] font-semibold text-ctp-subtext1 tabular-nums hover:bg-fg/[0.06]">
                {Math.round(viewport.k * 100)}%
              </button>
              <ToolButton icon="plus" label="Acercar" onClick={() => zoomBy(1.25)} kbd="+" />
              <ToolButton icon="fit" label="Ajustar a la pantalla" onClick={() => fitTo(schema)} kbd="F" />
              <span className="mx-0.5 hidden h-4 w-px bg-fg/10 @2xl:block" />
              <span className="hidden @2xl:contents">
                <ToolButton icon="grid" label="Minimapa" onClick={() => setUi((u) => ({ ...u, minimap: !u.minimap }))} active={ui.minimap} />
              </span>
              <ToolButton icon="keyboard" label="Atajos y ayuda" onClick={() => setHelp((v) => !v)} active={help} />
              {help && <HelpCard onClose={() => setHelp(false)} />}
            </div>
          </div>

          {showAi && (
            <AiPanel
              messages={aiMessages}
              setMessages={setAiMessages}
              getSql={() => (schema.tables.length ? toSql(schema, dialect) : "")}
              dialect={dialect}
              hasTables={schema.tables.length > 0}
              onApply={applyAi}
              onUndo={() => {
                end();
                undo();
              }}
              onClose={() => {
                setAi(false);
                rootRef.current?.focus({ preventScroll: true });
              }}
            />
          )}

          {showInspector && (
            <Inspector
              api={api}
              selection={sel}
              focusName={focusName}
              onClose={() => {
                setInspector(false);
                rootRef.current?.focus({ preventScroll: true });
              }}
            />
          )}
        </div>
      </div>

      {appSim && (
        <AppSim
          schema={schema}
          dialect={dialect}
          modelName={modelName}
          cache={appSim.cache}
          onCache={keepSim}
          onClose={() => {
            setAppSim(null);
            rootRef.current?.focus({ preventScroll: true });
          }}
        />
      )}

      {learn && (
        <Learning
          schema={schema}
          dialect={dialect}
          onClose={() => {
            setLearn(false);
            rootRef.current?.focus({ preventScroll: true });
          }}
          onTry={(text, name) => {
            setLearn(false);
            // Se abre como modelo nuevo: el del usuario no se toca
            onOpenAsModel(text, name);
          }}
        />
      )}

      {sim && (
        <DataSim
          schema={schema}
          dialect={dialect}
          onClose={() => {
            setSim(false);
            rootRef.current?.focus({ preventScroll: true });
          }}
        />
      )}
    </div>
  );
}

/** Barra mínima sobre lo seleccionado: las propiedades se abren solo si el usuario quiere. */
function SelectionBar({ schema, sel, viewport: vp, onEdit, onDuplicate, onDelete }: { schema: Schema; sel: NonNullable<Selection>; viewport: Viewport; onEdit: () => void; onDuplicate: () => void; onDelete: () => void }) {
  let x: number;
  let y: number;
  if (sel.kind === "table") {
    const t = tableById(schema, sel.id);
    if (!t) return null;
    x = vp.x + (t.x + tableSize(t).w / 2) * vp.k;
    y = vp.y + t.y * vp.k - 10;
  } else {
    const r = schema.relations.find((r) => r.id === sel.id);
    const g = r && edgeGeometry(schema, r, new Map(schema.tables.map((t) => [t.id, t])));
    if (!g) return null;
    x = vp.x + g.mid.x * vp.k;
    y = vp.y + g.mid.y * vp.k - 18;
  }
  const btn = "inline-flex h-7 items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium transition active:scale-95";
  return (
    <div className="pointer-events-none absolute z-10" style={{ left: x, top: y, transform: "translate(-50%, -100%)" }}>
      <div className="pointer-events-auto flex animate-pop items-center gap-0.5 rounded-xl border border-[var(--win-line)] bg-ctp-base/95 p-1 shadow-xl backdrop-blur" onPointerDown={(e) => e.stopPropagation()}>
        <button type="button" onClick={onEdit} title="Editar propiedades (Enter o doble clic)" className={`${btn} text-ctp-text hover:bg-fg/[0.07]`}>
          <Icon name="pencil" className="size-3.5" />
          Editar
        </button>
        {sel.kind === "table" && (
          <button type="button" onClick={onDuplicate} title="Duplicar (⌘D)" aria-label="Duplicar" className={`${btn} text-ctp-overlay1 hover:bg-fg/[0.07] hover:text-ctp-text`}>
            <Icon name="copy" className="size-3.5" />
          </button>
        )}
        <button type="button" onClick={onDelete} title="Eliminar (Supr)" aria-label="Eliminar" className={`${btn} text-ctp-overlay1 hover:bg-[#e5484d]/10 hover:text-[#e5484d]`}>
          <Icon name="trash" className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

const SHORTCUTS: [string, string][] = [
  ["Clic", "Seleccionar"],
  ["Doble clic / Enter", "Editar propiedades"],
  ["Doble clic en vacío", "Nueva tabla"],
  ["Arrastrar ● de una columna", "Crear relación"],
  ["Arrastrar fondo / Shift + rueda", "Moverse"],
  ["Rueda del mouse", "Zoom"],
  ["⇧N", "Nuevo modelo"],
  ["N · L · F", "Tabla · ordenar · ajustar"],
  ["I", "Asistente IA"],
  ["D", "Simular datos de prueba"],
  ["A", "Probar el modelo como app"],
  ["E", "Learning: aprende a diseñar"],
  ["Flechas", "Mover la tabla elegida"],
  ["Supr · ⌘D", "Eliminar · duplicar"],
  ["⌘Z · ⇧⌘Z", "Deshacer · rehacer"],
];

function HelpCard({ onClose }: { onClose: () => void }) {
  return (
    <div className="absolute right-0 bottom-11 w-72 animate-drop rounded-2xl border border-[var(--win-line)] bg-ctp-base p-3 shadow-2xl">
      <div className="mb-2 flex items-center">
        <p className="flex-1 text-[12.5px] font-semibold">Atajos</p>
        <button type="button" onClick={onClose} aria-label="Cerrar ayuda" className="grid size-6 place-items-center rounded-md text-ctp-overlay1 hover:bg-fg/[0.06]">
          <Icon name="x" className="size-3.5" />
        </button>
      </div>
      <dl className="space-y-1.5 text-[11.5px]">
        {SHORTCUTS.map(([k, v]) => (
          <div key={k} className="flex items-baseline gap-2">
            <dt className="shrink-0 rounded-md bg-fg/[0.06] px-1.5 py-0.5 font-mono text-[10.5px] text-ctp-subtext1">{k}</dt>
            <dd className="text-ctp-overlay1">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function EmptyState({ onAi, onSql, onSample, onTable }: { onAi: () => void; onSql: () => void; onSample: () => void; onTable: () => void }) {
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center p-6">
      <div className="pointer-events-auto max-w-sm animate-rise rounded-3xl border border-[var(--win-line)] bg-ctp-base/95 p-7 text-center shadow-2xl backdrop-blur">
        <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-accent/10 text-accent">
          <Icon name="diagram" className="size-7" />
        </div>
        <h3 className="mt-4 text-[17px] font-semibold tracking-tight">Dibuja tu base de datos</h3>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ctp-subtext1">Describe tu proyecto y la IA arma el modelo, pega tus CREATE TABLE, suelta un archivo .sql aquí o empieza desde cero. Las relaciones se dibujan solas.</p>
        <div className="mt-5 grid gap-2">
          <button type="button" onClick={onAi} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-accent text-[13px] font-semibold text-white transition hover:brightness-110 active:scale-[0.98]">
            <Icon name="sparkle" className="size-4" />
            Diseñar con IA
          </button>
          <button type="button" onClick={onSql} className="h-9 rounded-xl bg-fg/[0.06] text-[12.5px] font-medium transition hover:bg-fg/[0.1]">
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

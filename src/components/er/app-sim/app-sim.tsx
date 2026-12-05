"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/icons";
import {
  applyDelete,
  buildApp,
  buildStore,
  childRows,
  findRow,
  insertRow,
  linkedRows,
  listFields,
  planDelete,
  setLinks,
  sqlDelete,
  sqlInsert,
  sqlLinks,
  sqlSelect,
  sqlUpdate,
  subtitleOf,
  titleOf,
  updateRow,
  type AppModel,
  type ChildLink,
  type Entity,
  type FormValues,
  type ManyLink,
  type Row,
  type Store,
} from "@/lib/er/app-sim";
import { addRelation, suggestRelations, type Dialect, type Schema } from "@/lib/er/model";
import { DeleteDialog, FormDrawer, LinkEditor } from "./form";
import { Avatar, Card, Chip, EntityTile, GhostBtn, plural, PrimaryBtn, SimCtx, SqlBlock, useSim, Value, type FormReq, type Route, type Sim } from "./parts";

/**
 * "Probar como app": una aplicación generada desde el modelo, con listas,
 * fichas, formularios y relaciones navegables. Ocupa toda la ventana del
 * diagrama y no usa IA: todo sale de reglas sobre el esquema.
 */

export type SimCache = { fp: string; seed: number; store: Store };
type LogItem = { label: string; sql: string; at: number };

const fingerprint = (s: Schema) => JSON.stringify([s.tables.map((t) => [t.id, t.name, t.columns.map((c) => [c.id, c.name, c.type, c.pk, c.notNull, c.unique, c.check, c.default])]), s.relations.map((r) => [r.fromTable, r.fromColumns, r.toTable, r.toColumns, r.onDelete])]);

export function AppSim({ schema, dialect, modelName, cache, onCache, onClose }: { schema: Schema; dialect: Dialect; modelName: string; cache: SimCache | null; onCache: (c: SimCache) => void; onClose: () => void }) {
  // FK sin declarar (cliente_id sin REFERENCES) se usan igual, como en "Sugerir relaciones"
  const { full, inferred } = useMemo(() => {
    let s = schema;
    const sug = suggestRelations(schema);
    for (const x of sug) s = addRelation(s, x.fromTable, x.fromColumn, x.toTable, x.toColumn).schema;
    return { full: s, inferred: sug.length };
  }, [schema]);
  const app = useMemo(() => buildApp(full), [full]);
  const fp = useMemo(() => fingerprint(full), [full]);
  const [seed, setSeed] = useState(() => (cache?.fp === fp ? cache.seed : 1));
  const [store, setStore] = useState<Store>(() => (cache?.fp === fp ? cache.store : buildStore(app, 1)));
  const [route, setRoute] = useState<Route>({ v: "home" });
  const [forms, setForms] = useState<FormReq[]>([]);
  const [del, setDel] = useState<{ e: Entity; row: Row } | null>(null);
  const [learn, setLearn] = useState(false);
  const [log, setLog] = useState<LogItem[]>([]);
  const [toast, setToast] = useState<{ text: string; n: number; undo: boolean } | null>(null);
  const [menu, setMenu] = useState(false);
  const [undo, setUndo] = useState<Store[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLDivElement>(null);
  const formId = useRef(0);

  useEffect(() => rootRef.current?.focus({ preventScroll: true }), []);
  useEffect(() => onCache({ fp, seed, store }), [fp, seed, store, onCache]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(id);
  }, [toast]);

  const notify = (text: string, canUndo = true) => setToast((t) => ({ text, n: (t?.n ?? 0) + 1, undo: canUndo }));
  const commit = (next: Store, label: string, sql: string) => {
    setUndo((u) => [...u.slice(-40), store]);
    setStore(next);
    setLog((l) => [{ label, sql, at: Date.now() }, ...l].slice(0, 25));
    notify(label);
  };
  const doUndo = () => {
    const prev = undo[undo.length - 1];
    if (!prev) return;
    setUndo((u) => u.slice(0, -1));
    setStore(prev);
    notify("Cambio deshecho", false);
  };

  const go = (r: Route) => {
    setRoute(r);
    setMenu(false);
    mainRef.current?.scrollTo({ top: 0 });
  };

  const saveForm = (req: FormReq, values: FormValues, links: Map<string, Row[]>): Row | null => {
    const e = app.byId.get(req.e)!;
    let next = store;
    let row: Row;
    let sql: string;
    if (req.row) {
      const res = updateRow(e, next, req.row, values);
      next = res.store;
      row = res.row;
      sql = sqlUpdate(e, req.row, row, dialect);
    } else {
      const res = insertRow(e, next, values);
      next = res.store;
      row = res.row;
      sql = sqlInsert(e, row, dialect);
    }
    for (const l of e.many) {
      const want = links.get(l.id);
      if (!want) continue;
      const res = setLinks(app, next, l, row, want);
      next = res.store;
      if (res.added.length || res.removed.length) sql += `\n${sqlLinks(app, l, res.added, res.removed, dialect)}`;
    }
    const t = titleOf(app, e, row, next);
    commit(next, req.row ? `${e.singular} actualizado: ${t}` : `${e.singular} creado: ${t}`, sql);
    setForms((f) => f.filter((x) => x.id !== req.id));
    return row;
  };

  const sim: Sim = {
    app,
    store,
    dialect,
    learn,
    go,
    edit: (e, row, opts) => setForms((f) => [...f, { id: ++formId.current, e: e.id, row, ...opts }]),
    remove: (e, row) => setDel({ e, row }),
    link: (l, owner, rows) => {
      const res = setLinks(app, store, l, owner, rows);
      if (!res.added.length && !res.removed.length) return;
      const target = app.byId.get(l.target)!;
      const what = res.added.length ? `${res.added.length} ${res.added.length === 1 ? target.singular.toLowerCase() : target.label.toLowerCase()} asociado${res.added.length === 1 ? "" : "s"}` : `${res.removed.length} quitado${res.removed.length === 1 ? "" : "s"}`;
      commit(res.store, `${l.label}: ${what}`, sqlLinks(app, l, res.added, res.removed, dialect));
    },
  };

  const regenerate = () => {
    const s = seed + 1;
    setUndo((u) => [...u.slice(-40), store]);
    setSeed(s);
    setStore(buildStore(app, s));
    setRoute((r) => (r.v === "detail" ? { v: "list", e: r.e } : r));
    notify("Datos de prueba nuevos");
  };

  const main = app.entities.filter((e) => !e.junction);
  const links = app.entities.filter((e) => e.junction);
  const current = route.v === "home" ? null : app.byId.get(route.e) ?? null;
  const detailRow = route.v === "detail" && current ? findRow(store, current.id, route.k) : undefined;

  let view: ReactNode;
  if (route.v === "home" || !current) view = <Home name={modelName} inferred={inferred} log={log} />;
  else if (route.v === "list") view = <ListView key={current.id} e={current} />;
  else if (detailRow) view = <DetailView key={detailRow.k} e={current} row={detailRow} />;
  else view = <ListView key={current.id} e={current} />;

  const side = (
    <nav className="flex flex-col gap-0.5 p-2.5">
      <SideItem active={route.v === "home"} onClick={() => go({ v: "home" })} icon={<span className="grid size-7 place-items-center rounded-lg bg-fg/[0.06]"><Icon name="home" className="size-4" /></span>} label="Inicio" />
      <p className="mt-3 mb-1 px-2.5 text-[10.5px] font-semibold tracking-wide text-ctp-overlay1 uppercase">Secciones</p>
      {main.map((e) => (
        <SideItem key={e.id} active={current?.id === e.id} onClick={() => go({ v: "list", e: e.id })} icon={<EntityTile e={e} size="sm" />} label={e.label} count={store[e.id]?.length ?? 0} />
      ))}
      {links.length > 0 && (
        <>
          <p className="mt-3 mb-1 px-2.5 text-[10.5px] font-semibold tracking-wide text-ctp-overlay1 uppercase" title="Tablas intermedias N:M: se editan desde sus registros">
            Tablas de enlace
          </p>
          {links.map((e) => (
            <SideItem key={e.id} small active={current?.id === e.id} onClick={() => go({ v: "list", e: e.id })} icon={<Icon name="link" className="size-3.5 text-ctp-overlay1" />} label={e.label} count={store[e.id]?.length ?? 0} />
          ))}
        </>
      )}
    </nav>
  );

  return (
    <SimCtx.Provider value={sim}>
      <div
        ref={rootRef}
        tabIndex={-1}
        role="dialog"
        aria-label={`Simulación de app: ${modelName}`}
        onKeyDown={(e) => {
          e.stopPropagation();
          const tag = (e.target as HTMLElement).tagName;
          if (e.key === "Escape") {
            if (del) setDel(null);
            else if (forms.length) setForms((f) => f.slice(0, -1));
            else if (menu) setMenu(false);
            else if (route.v === "detail") go({ v: "list", e: route.e });
            else onClose();
          } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !["INPUT", "TEXTAREA"].includes(tag)) {
            e.preventDefault();
            doUndo();
          }
        }}
        className="absolute inset-0 z-50 flex animate-fade flex-col bg-ctp-base outline-none"
      >
        {/* Barra superior */}
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-[var(--win-line)] px-3 @3xl:px-4">
          <button type="button" onClick={() => setMenu((v) => !v)} aria-label="Secciones" className="grid size-9 place-items-center rounded-lg text-ctp-overlay1 hover:bg-fg/[0.06] @3xl:hidden">
            <Icon name="menu" className="size-4" />
          </button>
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-accent to-ctp-mauve text-white shadow-sm">
            <Icon name="window" className="size-4.5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[14px] font-semibold tracking-tight">{modelName}</h2>
            <p className="truncate text-[11.5px] text-ctp-overlay1">
              App simulada · {main.length} secciones · datos de prueba en memoria
            </p>
          </div>
          <GhostBtn icon="code" active={learn} onClick={() => setLearn((v) => !v)} title="Modo aprendizaje: ver el SQL de cada acción">
            <span className="hidden @3xl:inline">Ver SQL</span>
          </GhostBtn>
          <GhostBtn icon="dice" onClick={regenerate} title="Generar otros datos de prueba">
            <span className="hidden @3xl:inline">Otros datos</span>
          </GhostBtn>
          <span className="mx-1 h-5 w-px bg-fg/10" />
          <button type="button" onClick={onClose} title="Volver al diagrama (Esc)" className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--win-line)] px-3 text-[12.5px] font-medium text-ctp-subtext1 transition hover:bg-fg/[0.06] hover:text-ctp-text active:scale-95">
            <Icon name="back" className="size-3.5" />
            <span className="hidden @xl:inline">Volver al diagrama</span>
          </button>
        </header>

        <div className="relative flex min-h-0 flex-1">
          <aside className="hidden w-60 shrink-0 overflow-y-auto border-r border-[var(--win-line)] bg-ctp-base @3xl:block">{side}</aside>
          {menu && <aside className="absolute inset-y-0 left-0 z-30 w-64 animate-drop overflow-y-auto border-r border-[var(--win-line)] bg-ctp-base shadow-2xl @3xl:hidden">{side}</aside>}

          <div className="flex min-w-0 flex-1 flex-col bg-ctp-mantle">
            <div ref={mainRef} className="min-h-0 flex-1 overflow-y-auto">
              <div className="@container mx-auto max-w-6xl px-4 py-5 @3xl:px-8 @3xl:py-7">{view}</div>
            </div>
            {learn && <LearnPanel route={route} e={current} log={log} />}
          </div>

          {forms.map((req, i) => (
            <FormDrawer key={req.id} req={req} depth={i} onSave={(v, l) => saveForm(req, v, l)} onClose={() => setForms((f) => f.filter((x) => x.id !== req.id))} />
          ))}
        </div>

        {del && (
          <DeleteDialog
            e={del.e}
            row={del.row}
            onClose={() => setDel(null)}
            onConfirm={() => {
              const plan = planDelete(app, store, del.e.id, [del.row.k]);
              if (plan.blockers.length) return;
              const sql = sqlDelete(app, store, plan, dialect);
              const t = titleOf(app, del.e, del.row, store);
              commit(applyDelete(app, store, plan), `${del.e.singular} eliminado: ${t}`, sql);
              setDel(null);
              if (route.v === "detail" && route.k === del.row.k) go({ v: "list", e: del.e.id });
            }}
          />
        )}

        {toast && (
          <div key={toast.n} className={`pointer-events-none absolute inset-x-0 z-[60] flex justify-center px-4 transition-[bottom] ${learn && !forms.length ? "bottom-60" : "bottom-5"}`}>
            <div className="pointer-events-auto flex max-w-lg animate-rise items-center gap-3 rounded-2xl bg-ctp-text py-2.5 pr-2.5 pl-4 text-[12.5px] text-ctp-base shadow-2xl">
              <Icon name="check" className="size-4 shrink-0 text-ctp-green" />
              <span className="min-w-0 truncate">{toast.text}</span>
              {toast.undo && undo.length > 0 && (
                <button type="button" onClick={doUndo} className="shrink-0 rounded-lg bg-ctp-base/15 px-2.5 py-1 font-semibold hover:bg-ctp-base/25">
                  Deshacer
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </SimCtx.Provider>
  );
}

function SideItem({ active, onClick, icon, label, count, small }: { active: boolean; onClick: () => void; icon: ReactNode; label: string; count?: number; small?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex items-center gap-2.5 rounded-xl px-2.5 text-left transition ${small ? "py-1.5" : "py-2"} ${active ? "bg-accent/12 text-accent" : "text-ctp-subtext1 hover:bg-fg/[0.05] hover:text-ctp-text"}`}
    >
      {icon}
      <span className={`min-w-0 flex-1 truncate ${small ? "text-[12px]" : "text-[13px] font-medium"}`}>{label}</span>
      {count !== undefined && <span className={`rounded-full px-1.5 text-[10.5px] tabular-nums ${active ? "bg-accent/15" : "bg-fg/[0.06] text-ctp-overlay1"}`}>{count}</span>}
    </button>
  );
}

// ── Inicio ─────────────────────────────────────────────────────────────────

function Home({ name, inferred, log }: { name: string; inferred: number; log: LogItem[] }) {
  const { app, store, go, edit } = useSim();
  const main = app.entities.filter((e) => !e.junction);
  // Las entidades "centrales" (con más relaciones) primero en lo reciente
  const core = [...main].sort((a, b) => b.children.length + b.many.length - (a.children.length + a.many.length)).slice(0, 2);
  const rels = app.schema.relations.length;

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-accent to-ctp-mauve p-6 text-white shadow-lg @3xl:p-8">
        <div className="pointer-events-none absolute -top-16 -right-10 size-56 rounded-full bg-white/10 blur-2xl" />
        <p className="text-[12px] font-medium tracking-wide text-white/75 uppercase">Tu app de prueba</p>
        <h1 className="mt-1 text-[24px] font-semibold tracking-tight @3xl:text-[28px]">{name}</h1>
        <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-white/85">
          Generada desde tu modelo: {app.schema.tables.length} tablas y {rels} relaciones. Crea, edita y elimina registros: todo respeta las reglas del modelo (obligatorios, únicos, llaves foráneas y ON DELETE).
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {main.slice(0, 3).map((e) => (
            <button key={e.id} type="button" onClick={() => edit(e, null)} className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-white/15 px-3 text-[12px] font-semibold backdrop-blur transition hover:bg-white/25 active:scale-[0.97]">
              <Icon name="plus" className="size-3.5" />
              {e.singular}
            </button>
          ))}
        </div>
      </div>

      {inferred > 0 && (
        <p className="flex items-center gap-2 rounded-2xl border border-ctp-yellow/30 bg-ctp-yellow/8 px-4 py-3 text-[12.5px] text-ctp-subtext1">
          <Icon name="info" className="size-4 shrink-0 text-ctp-yellow" />
          Tu modelo tiene {inferred} {inferred === 1 ? "columna que parece llave foránea" : "columnas que parecen llaves foráneas"} sin REFERENCES. La app {inferred === 1 ? "la usa" : "las usa"} como relaciones; decláralas en el diagrama para que la base también las proteja.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-3 @4xl:grid-cols-4">
        {main.map((e, i) => (
          <button
            key={e.id}
            type="button"
            onClick={() => go({ v: "list", e: e.id })}
            className="group animate-rise rounded-2xl border border-[var(--win-line)] bg-ctp-base p-4 text-left shadow-[0_1px_2px_rgb(0_0_0/0.04)] transition hover:-translate-y-0.5 hover:shadow-lg"
            style={{ animationDelay: `${i * 40}ms` }}
          >
            <div className="flex items-center justify-between">
              <EntityTile e={e} />
              <Icon name="chevron" className="size-4 text-ctp-overlay0 transition group-hover:translate-x-0.5 group-hover:text-accent" />
            </div>
            <p className="mt-3 text-[26px] leading-none font-semibold tracking-tight tabular-nums">{store[e.id]?.length ?? 0}</p>
            <p className="mt-1 truncate text-[12.5px] text-ctp-subtext1">{e.label}</p>
          </button>
        ))}
      </div>

      <div className="grid gap-4 @3xl:grid-cols-2">
        {core.map((e) => (
          <Card key={e.id} className="p-4">
            <div className="mb-2 flex items-center gap-2">
              <EntityTile e={e} size="sm" />
              <h3 className="flex-1 text-[13px] font-semibold">{e.label} recientes</h3>
              <button type="button" onClick={() => go({ v: "list", e: e.id })} className="text-[12px] font-medium text-accent hover:underline">
                Ver todos
              </button>
            </div>
            <ul>
              {(store[e.id] ?? []).slice(0, 5).map((r) => (
                <RowLine key={r.k} e={e} row={r} />
              ))}
              {!store[e.id]?.length && <li className="py-4 text-center text-[12px] text-ctp-overlay1">Aún no hay registros</li>}
            </ul>
          </Card>
        ))}
      </div>

      {log.length > 0 && (
        <Card className="p-4">
          <h3 className="mb-2 text-[13px] font-semibold">Actividad de esta sesión</h3>
          <ul className="space-y-1">
            {log.slice(0, 6).map((l) => (
              <li key={l.at} className="flex items-center gap-2 text-[12.5px] text-ctp-subtext1">
                <span className="size-1.5 rounded-full bg-accent" />
                <span className="min-w-0 flex-1 truncate">{l.label}</span>
                <span className="text-[11px] text-ctp-overlay0">{new Date(l.at).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" })}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function RowLine({ e, row, extra }: { e: Entity; row: Row; extra?: ReactNode }) {
  const { app, store, go } = useSim();
  const t = titleOf(app, e, row, store);
  const sub = subtitleOf(app, store, e, row);
  const st = e.status ? row.v[e.status] : null;
  return (
    <li>
      <button type="button" onClick={() => go({ v: "detail", e: e.id, k: row.k })} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-fg/[0.04]">
        <Avatar e={e} title={t} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium">{t}</span>
          {sub && <span className="block truncate text-[11.5px] text-ctp-overlay1">{sub}</span>}
        </span>
        {extra}
        {st !== null && st !== undefined && st !== "" && <Chip value={String(st)} size="sm" />}
      </button>
    </li>
  );
}

// ── Lista ──────────────────────────────────────────────────────────────────

const PAGE = 30;

function ListView({ e }: { e: Entity }) {
  const { app, store, edit, go } = useSim();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [mode, setMode] = useState<"cards" | "table">(e.layout);
  const [sort, setSort] = useState<{ col: string; dir: 1 | -1 } | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const rows = useMemo(() => store[e.id] ?? [], [store, e.id]);
  const cols = listFields(e, mode === "table" ? 5 : 3);
  const st = e.status ? e.byCol.get(e.status)! : null;

  const statusCounts = useMemo(() => {
    if (!st) return [];
    const m = new Map<string, number>();
    for (const r of rows) {
      const v = r.v[st.id];
      if (v !== null && v !== undefined && v !== "") m.set(String(v), (m.get(String(v)) ?? 0) + 1);
    }
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [rows, st]);

  const view = useMemo(() => {
    const s = q.trim().toLowerCase();
    let out = rows.map((r) => ({ r, t: titleOf(app, e, r, store) }));
    if (s) out = out.filter(({ r, t }) => t.toLowerCase().includes(s) || e.fields.some((f) => !f.fk && f.kind !== "password" && r.v[f.id] !== null && String(r.v[f.id]).toLowerCase().includes(s)) || subtitleOf(app, store, e, r).toLowerCase().includes(s));
    if (status && st) out = out.filter(({ r }) => String(r.v[st.id]) === status);
    if (sort) {
      const f = sort.col === "__title" ? null : e.byCol.get(sort.col)!;
      out = [...out].sort((a, b) => {
        const va = f ? a.r.v[f.id] : a.t;
        const vb = f ? b.r.v[f.id] : b.t;
        if (va === vb) return 0;
        if (va === null || va === undefined) return 1;
        if (vb === null || vb === undefined) return -1;
        return (typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "es", { numeric: true })) * sort.dir;
      });
    }
    return out;
  }, [rows, q, status, st, sort, app, e, store]);

  const head = (id: string, label: string, right?: boolean) => (
    <th key={id} className={`sticky top-0 z-10 bg-ctp-base px-3 py-2.5 text-[11px] font-semibold tracking-wide text-ctp-overlay1 uppercase ${right ? "text-right" : "text-left"}`}>
      <button type="button" onClick={() => setSort((s) => (s?.col === id ? (s.dir === 1 ? { col: id, dir: -1 } : null) : { col: id, dir: 1 }))} className="inline-flex items-center gap-1 hover:text-ctp-text">
        {label}
        {sort?.col === id && <Icon name="chevron" className={`size-3 ${sort.dir === 1 ? "-rotate-90" : "rotate-90"}`} />}
      </button>
    </th>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <EntityTile e={e} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[21px] font-semibold tracking-tight">{e.label}</h1>
          <p className="text-[12.5px] text-ctp-overlay1">
            {rows.length} {rows.length === 1 ? "registro" : "registros"}
            {e.junction && " · tabla de enlace N:M"}
          </p>
        </div>
        <PrimaryBtn onClick={() => edit(e, null)}>Agregar {e.singular.toLowerCase()}</PrimaryBtn>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ctp-overlay1" />
          <input
            value={q}
            onChange={(ev) => (setQ(ev.target.value), setLimit(PAGE))}
            onKeyDown={(ev) => ev.key === "Escape" && q && (ev.stopPropagation(), setQ(""))}
            placeholder={`Buscar en ${e.label.toLowerCase()}`}
            className="h-10 w-full rounded-xl border border-[var(--win-line)] bg-ctp-base pr-3 pl-9 text-[13px] outline-none transition focus:border-accent focus:ring-3 focus:ring-accent/15"
          />
        </div>
        <div className="inline-flex rounded-xl border border-[var(--win-line)] bg-ctp-base p-0.5">
          {(["cards", "table"] as const).map((m) => (
            <button key={m} type="button" onClick={() => setMode(m)} aria-label={m === "cards" ? "Tarjetas" : "Tabla"} title={m === "cards" ? "Tarjetas" : "Tabla"} className={`grid h-8 w-9 place-items-center rounded-lg transition ${mode === m ? "bg-accent/12 text-accent" : "text-ctp-overlay1 hover:text-ctp-text"}`}>
              <Icon name={m === "cards" ? "grid" : "rows"} className="size-4" />
            </button>
          ))}
        </div>
      </div>

      {statusCounts.length > 1 && st && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex items-center gap-1 text-[11.5px] text-ctp-overlay1">
            <Icon name="filter" className="size-3.5" />
            {st.label}
          </span>
          <button type="button" onClick={() => setStatus(null)} className={`rounded-full px-3 py-1 text-[12px] font-medium transition ${!status ? "bg-ctp-text text-ctp-base" : "bg-ctp-base text-ctp-subtext1 ring-1 ring-[var(--win-line)] hover:ring-accent/50"}`}>
            Todos · {rows.length}
          </button>
          {statusCounts.map(([v, n]) => (
            <button key={v} type="button" onClick={() => setStatus(status === v ? null : v)} className={`rounded-full transition ${status === v ? "ring-2 ring-accent" : "ring-1 ring-transparent hover:ring-[var(--win-line)]"}`}>
              <span className="pointer-events-none inline-flex items-center gap-1">
                <Chip value={`${v} · ${n}`} />
              </span>
            </button>
          ))}
        </div>
      )}

      {!rows.length ? (
        <Card className="grid place-items-center px-6 py-14 text-center">
          <EntityTile e={e} size="lg" />
          <p className="mt-3 text-[15px] font-semibold">Aún no hay {e.label.toLowerCase()}</p>
          <p className="mt-1 text-[12.5px] text-ctp-overlay1">Crea el primero para verlo aquí.</p>
          <div className="mt-4">
            <PrimaryBtn onClick={() => edit(e, null)}>Agregar {e.singular.toLowerCase()}</PrimaryBtn>
          </div>
        </Card>
      ) : !view.length ? (
        <Card className="px-6 py-10 text-center text-[13px] text-ctp-overlay1">Nada coincide con tu búsqueda.</Card>
      ) : mode === "cards" ? (
        <div className="grid grid-cols-1 gap-3 @xl:grid-cols-2 @4xl:grid-cols-3">
          {view.slice(0, limit).map(({ r, t }, i) => (
            <div
              key={r.k}
              role="button"
              tabIndex={0}
              onClick={() => go({ v: "detail", e: e.id, k: r.k })}
              onKeyDown={(ev) => ev.key === "Enter" && go({ v: "detail", e: e.id, k: r.k })}
              className="group relative animate-rise cursor-pointer rounded-2xl border border-[var(--win-line)] bg-ctp-base p-4 shadow-[0_1px_2px_rgb(0_0_0/0.04)] transition hover:-translate-y-0.5 hover:shadow-lg"
              style={{ animationDelay: `${Math.min(i, 12) * 25}ms` }}
            >
              <div className="flex items-start gap-3">
                <Avatar e={e} title={t} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold">{t}</p>
                  <p className="truncate text-[12px] text-ctp-overlay1">{subtitleOf(app, store, e, r) || " "}</p>
                </div>
                <RowActions e={e} r={r} />
              </div>
              {st && r.v[st.id] !== null && r.v[st.id] !== "" && (
                <div className="mt-3">
                  <Chip value={String(r.v[st.id])} size="sm" />
                </div>
              )}
              {cols.length > 0 && (
                <dl className="mt-3 space-y-1.5 border-t border-[var(--win-line)] pt-3">
                  {cols.map((f) => (
                    <div key={f.id} className="flex items-center justify-between gap-3 text-[12px]">
                      <dt className="shrink-0 text-ctp-overlay1">{f.label}</dt>
                      <dd className="flex min-w-0 justify-end">
                        <Value f={f} v={r.v[f.id]} stop />
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="max-h-[70vh] overflow-auto">
            <table className="w-full border-collapse text-[12.5px]">
              <thead className="border-b border-[var(--win-line)]">
                <tr>
                  {head("__title", e.title.length ? e.byCol.get(e.title[0])!.label : e.singular)}
                  {st && head(st.id, st.label)}
                  {cols.map((f) => head(f.id, f.label, ["money", "int", "dec"].includes(f.kind) && !f.fk))}
                  <th className="sticky top-0 z-10 w-20 bg-ctp-base" />
                </tr>
              </thead>
              <tbody>
                {view.slice(0, limit).map(({ r, t }) => (
                  <tr key={r.k} onClick={() => go({ v: "detail", e: e.id, k: r.k })} className="group cursor-pointer border-b border-[var(--win-line)] transition last:border-0 hover:bg-accent/[0.04]">
                    <td className="max-w-72 px-3 py-2.5">
                      <span className="flex items-center gap-2.5">
                        <Avatar e={e} title={t} size="sm" />
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{t}</span>
                          <span className="block truncate text-[11px] text-ctp-overlay1">{subtitleOf(app, store, e, r)}</span>
                        </span>
                      </span>
                    </td>
                    {st && <td className="px-3 py-2.5">{r.v[st.id] === null || r.v[st.id] === "" ? <span className="text-ctp-overlay0">—</span> : <Chip value={String(r.v[st.id])} size="sm" />}</td>}
                    {cols.map((f) => (
                      <td key={f.id} className={`max-w-56 px-3 py-2.5 ${["money", "int", "dec"].includes(f.kind) && !f.fk ? "text-right" : ""}`}>
                        <span className="flex min-w-0" style={{ justifyContent: ["money", "int", "dec"].includes(f.kind) && !f.fk ? "flex-end" : undefined }}>
                          <Value f={f} v={r.v[f.id]} stop />
                        </span>
                      </td>
                    ))}
                    <td className="px-2 py-2.5 text-right">
                      <RowActions e={e} r={r} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {view.length > limit && (
        <div className="flex justify-center">
          <GhostBtn onClick={() => setLimit((l) => l + PAGE)} icon="chevron">
            Ver más ({view.length - limit})
          </GhostBtn>
        </div>
      )}
    </div>
  );

}

// ── Ficha de un registro ───────────────────────────────────────────────────

type Tab = { id: string; label: string; count: number; kind: "many" | "one" | "nm"; child?: ChildLink; link?: ManyLink };

function RowActions({ e, r }: { e: Entity; r: Row }) {
  const { edit, remove } = useSim();
  return (
    <span className="inline-flex shrink-0 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100" onClick={(ev) => ev.stopPropagation()}>
      <button type="button" title="Editar" aria-label="Editar" onClick={() => edit(e, r)} className="grid size-7 place-items-center rounded-lg text-ctp-overlay1 hover:bg-fg/[0.08] hover:text-ctp-text">
        <Icon name="pencil" className="size-3.5" />
      </button>
      <button type="button" title="Eliminar" aria-label="Eliminar" onClick={() => remove(e, r)} className="grid size-7 place-items-center rounded-lg text-ctp-overlay1 hover:bg-ctp-red/12 hover:text-ctp-red">
        <Icon name="trash" className="size-3.5" />
      </button>
    </span>
  );
}

function DetailView({ e, row }: { e: Entity; row: Row }) {
  const { app, store, go, edit, remove, link } = useSim();
  const t = titleOf(app, e, row, store);
  const sub = subtitleOf(app, store, e, row);
  const st = e.status ? row.v[e.status] : null;

  const tabs: Tab[] = [
    ...e.children.map((c) => ({ id: c.rel.id, label: c.label, count: childRows(store, c, row).length, kind: c.kind, child: c })),
    ...e.many.map((l) => ({ id: l.id, label: l.label, count: linkedRows(store, l, row).length, kind: "nm" as const, link: l })),
  ];
  const [tab, setTab] = useState(tabs[0]?.id ?? "");
  const active = tabs.find((x) => x.id === tab) ?? tabs[0];
  const info = e.fields.filter((f) => !e.title.includes(f.id) && f.id !== e.status);

  return (
    <div className="space-y-4">
      <nav className="flex items-center gap-1.5 text-[12.5px] text-ctp-overlay1">
        <button type="button" onClick={() => go({ v: "list", e: e.id })} className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 hover:bg-fg/[0.06] hover:text-ctp-text">
          <Icon name="back" className="size-3.5" />
          {e.label}
        </button>
        <Icon name="chevron" className="size-3" />
        <span className="truncate text-ctp-subtext1">{t}</span>
      </nav>

      <Card className="relative overflow-hidden p-5 @3xl:p-6">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-20" style={{ background: `linear-gradient(180deg, color-mix(in srgb, ${e.color} 12%, transparent), transparent)` }} />
        <div className="relative flex flex-wrap items-center gap-4">
          <Avatar e={e} title={t} size="xl" />
          <div className="min-w-0 flex-1">
            <p className="text-[11.5px] font-semibold tracking-wide uppercase" style={{ color: e.color }}>
              {e.singular}
            </p>
            <h1 className="truncate text-[22px] font-semibold tracking-tight">{t}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[12.5px] text-ctp-overlay1">
              {sub && <span className="truncate">{sub}</span>}
              {st !== null && st !== undefined && st !== "" && <Chip value={String(st)} />}
            </div>
          </div>
          <div className="flex gap-2">
            <GhostBtn icon="trash" onClick={() => remove(e, row)} title="Eliminar">
              <span className="hidden @xl:inline">Eliminar</span>
            </GhostBtn>
            <PrimaryBtn icon="pencil" onClick={() => edit(e, row)}>
              Editar
            </PrimaryBtn>
          </div>
        </div>
      </Card>

      <div className={`grid gap-4 ${tabs.length ? "@4xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]" : ""}`}>
        <Card className="p-5">
          <h3 className="mb-3 text-[13px] font-semibold">Información</h3>
          <dl className="divide-y divide-[var(--win-line)]">
            {info.map((f) => (
              <div key={f.id} className="flex items-center justify-between gap-4 py-2.5 text-[12.5px]">
                <dt className="shrink-0 text-ctp-overlay1">{f.label}</dt>
                <dd className="flex min-w-0 justify-end text-right">
                  {f.kind === "longtext" ? <span className="text-left leading-relaxed">{String(row.v[f.id] ?? "—")}</span> : <Value f={f} v={row.v[f.id]} />}
                </dd>
              </div>
            ))}
            {!info.length && <p className="py-3 text-[12.5px] text-ctp-overlay1">Sin más datos.</p>}
          </dl>
        </Card>

        {tabs.length > 0 && active && (
          <Card className="min-w-0 p-2">
            <div className="flex gap-1 overflow-x-auto border-b border-[var(--win-line)] px-2 pb-2">
              {tabs.map((x) => (
                <button key={x.id} type="button" onClick={() => setTab(x.id)} className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition ${x.id === active.id ? "bg-accent/12 text-accent" : "text-ctp-subtext1 hover:bg-fg/[0.05]"}`}>
                  {x.kind === "nm" && <Icon name="tag" className="size-3.5" />}
                  {x.label}
                  <span className={`rounded-full px-1.5 text-[10.5px] tabular-nums ${x.id === active.id ? "bg-accent/15" : "bg-fg/[0.06] text-ctp-overlay1"}`}>{x.count}</span>
                </button>
              ))}
            </div>
            <div key={active.id} className="animate-fade p-3">
              {active.kind === "nm" && active.link ? (
                <div>
                  <p className="mb-3 text-[12px] text-ctp-overlay1">
                    Relación muchos a muchos guardada en <b className="text-ctp-subtext1">{app.byId.get(active.link.junction)!.label.toLowerCase()}</b>. Agrega o quita para crear o borrar filas de enlace.
                  </p>
                  <LinkEditor link={active.link} rows={linkedRows(store, active.link, row)} onChange={(rows) => link(active.link!, row, rows)} />
                </div>
              ) : (
                active.child && <ChildList c={active.child} parent={row} />
              )}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

function ChildList({ c, parent }: { c: ChildLink; parent: Row }) {
  const { app, store, edit } = useSim();
  const ce = app.byId.get(c.table)!;
  const rows = childRows(store, c, parent);
  const fields = listFields(ce, 4).filter((f) => f.id !== c.fkCol);
  const add = () => edit(ce, null, { preset: { [c.fkCol]: parent.v[c.refCol] }, lock: [c.fkCol] });
  const canAdd = c.kind === "many" || rows.length === 0;
  return (
    <div>
      {rows.length ? (
        <ul className="-mx-1">
          {rows.slice(0, 50).map((r) => (
            <RowLine
              key={r.k}
              e={ce}
              row={r}
              extra={
                <span className="hidden min-w-0 items-center gap-3 @2xl:flex">
                  {fields.slice(0, 2).map((f) => (
                    <span key={f.id} className="flex max-w-40 min-w-0 text-[12px]">
                      <Value f={f} v={r.v[f.id]} stop />
                    </span>
                  ))}
                </span>
              }
            />
          ))}
        </ul>
      ) : (
        <div className="grid place-items-center py-8 text-center">
          <EntityTile e={ce} />
          <p className="mt-2 text-[12.5px] text-ctp-overlay1">{c.kind === "one" ? `Sin ${ce.singular.toLowerCase()} asociado` : `Aún no tiene ${ce.label.toLowerCase()}`}</p>
        </div>
      )}
      {rows.length > 50 && <p className="px-2 pt-2 text-[11.5px] text-ctp-overlay1">Mostrando 50 de {rows.length}.</p>}
      {canAdd && (
        <button type="button" onClick={add} className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-fg/15 py-2.5 text-[12.5px] font-medium text-ctp-subtext1 transition hover:border-accent hover:bg-accent/5 hover:text-accent">
          <Icon name="plus" className="size-3.5" />
          Agregar {ce.singular.toLowerCase()}
        </button>
      )}
      {c.kind === "one" && rows.length > 0 && <p className="mt-2 px-2 text-[11.5px] text-ctp-overlay1">Relación 1:1: solo puede tener {plural(1, ce)}.</p>}
    </div>
  );
}

// ── Panel de aprendizaje (SQL) ─────────────────────────────────────────────

function LearnPanel({ route, e, log }: { route: Route; e: Entity | null; log: LogItem[] }) {
  const { app, dialect } = useSim();
  const [tab, setTab] = useState<"consulta" | "historial">("consulta");
  const select = e ? sqlSelect(app, e, dialect) : "-- Elige una sección para ver la consulta que la alimenta";
  return (
    <div className="h-56 shrink-0 animate-rise border-t border-[var(--win-line)] bg-ctp-base">
      <div className="flex items-center gap-1 border-b border-[var(--win-line)] px-3 py-1.5">
        <Icon name="code" className="mr-1 size-4 text-accent" />
        {(["consulta", "historial"] as const).map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} className={`rounded-lg px-2.5 py-1 text-[12px] font-medium transition ${tab === t ? "bg-accent/12 text-accent" : "text-ctp-overlay1 hover:text-ctp-text"}`}>
            {t === "consulta" ? (route.v === "detail" ? "Consulta de la sección" : "Consulta de esta vista") : `Historial · ${log.length}`}
          </button>
        ))}
        <span className="ml-auto text-[11px] text-ctp-overlay0">Así se vería en SQL real</span>
      </div>
      <div className="h-[calc(100%-41px)] overflow-y-auto p-3">
        {tab === "consulta" ? (
          <SqlBlock code={select} />
        ) : log.length ? (
          <div className="space-y-3">
            {log.map((l) => (
              <div key={l.at}>
                <p className="mb-1 text-[11.5px] font-medium text-ctp-subtext1">{l.label}</p>
                <SqlBlock code={l.sql} />
              </div>
            ))}
          </div>
        ) : (
          <p className="py-6 text-center text-[12.5px] text-ctp-overlay1">Crea, edita o elimina algo y aquí verás el SQL que se ejecutaría.</p>
        )}
      </div>
    </div>
  );
}

export type { AppModel };

"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { CopyButton } from "@/components/ui/copy-button";
import { Icon } from "@/components/ui/icons";
import { formatCell, generateData, toCsv, toInserts, toJsonData, type Cell, type TableData } from "@/lib/er/fake-data";
import { DIALECTS, type Dialect, type Schema } from "@/lib/er/model";
import { download, Segmented } from "./ui";

type View = "tabla" | "sql" | "json" | "csv";
const PREVIEW_ROWS = 200;
const TEXT_LINES = 1500;
const MAX_ROWS = 1000;

const clampRows = (n: number) => Math.max(0, Math.min(MAX_ROWS, Math.round(Number.isFinite(n) ? n : 0)));

/** Ventana para generar datos de prueba coherentes con el diagrama. */
export function DataSim({ schema, dialect: initialDialect, onClose }: { schema: Schema; dialect: Dialect; onClose: () => void }) {
  const [base, setBase] = useState(10);
  const [overrides, setOverrides] = useState<Record<string, number>>({});
  const [seed, setSeed] = useState(1);
  const [now] = useState(() => new Date());
  const [view, setView] = useState<View>("tabla");
  const [dialect, setDialect] = useState(initialDialect);
  const [sel, setSel] = useState<string | null>(null);
  const [back, setBack] = useState<string | null>(null);
  const [flash, setFlash] = useState<{ table: string; row: number; n: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const dBase = useDeferredValue(base);
  const dOverrides = useDeferredValue(overrides);
  const res = useMemo(() => generateData(schema, { rows: (t) => dOverrides[t.id] ?? dBase, seed, now }), [schema, dBase, dOverrides, seed, now]);
  const stale = dBase !== base || dOverrides !== overrides;
  const active: TableData | undefined = res.tables.find((x) => x.table.id === sel) ?? res.tables[0];

  const text = useMemo(() => {
    if (view === "sql") return toInserts(res, dialect);
    if (view === "json") return toJsonData(res);
    return active ? toCsv(active) : "";
  }, [res, view, dialect, active]);
  const shown = useMemo(() => {
    const lines = text.split("\n");
    return lines.length > TEXT_LINES ? { text: lines.slice(0, TEXT_LINES).join("\n"), cut: lines.length } : { text, cut: 0 };
  }, [text]);
  const file = view === "sql" ? `datos-${dialect}.sql` : view === "json" ? "datos.json" : `${active?.table.name ?? "tabla"}.csv`;

  useEffect(() => rootRef.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    if (!flash) return;
    gridRef.current?.querySelector(`[data-row="${flash.row}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
    const id = setTimeout(() => setFlash(null), 1800);
    return () => clearTimeout(id);
  }, [flash]);

  /** Clic en una llave foránea: ir a la fila de la tabla padre. */
  const follow = (td: TableData, colIdx: number, value: Cell) => {
    const col = td.table.columns[colIdx];
    const rel = schema.relations.find((r) => r.fromTable === td.table.id && r.fromColumns.includes(col.id));
    const parent = rel && res.tables.find((x) => x.table.id === rel.toTable);
    if (!rel || !parent) return;
    const k = rel.fromColumns.indexOf(col.id);
    const pi = parent.table.columns.findIndex((c) => c.id === rel.toColumns[k]);
    const row = parent.rows.findIndex((r) => r[pi] === value);
    if (row < 0) return;
    setBack(td.table.id === parent.table.id ? back : td.table.id);
    setSel(parent.table.id);
    setView("tabla");
    setFlash({ table: parent.table.id, row, n: Date.now() });
  };

  const fkCols = useMemo(() => {
    const out = new Map<string, Set<string>>();
    for (const r of schema.relations) {
      const set = out.get(r.fromTable) ?? new Set<string>();
      r.fromColumns.forEach((c) => set.add(c));
      out.set(r.fromTable, set);
    }
    return out;
  }, [schema.relations]);

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Simular datos"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") onClose();
      }}
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
      className="absolute inset-0 z-50 flex animate-fade items-stretch justify-center bg-black/30 p-2 outline-none backdrop-blur-[2px] @3xl:p-6"
    >
      <div className="flex min-h-0 w-full max-w-6xl animate-drop flex-col overflow-hidden rounded-2xl border border-[var(--win-line)] bg-ctp-base shadow-2xl">
        {/* Encabezado */}
        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-[var(--win-line)] px-4 py-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent/12 text-accent">
            <Icon name="dice" className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[14px] font-semibold">Simular datos</h2>
            <p className="truncate text-[11.5px] text-ctp-overlay1">
              <span className="tabular-nums">{res.total.toLocaleString("es")}</span> filas que respetan tipos, llaves, relaciones y CHECK
              {stale && <span className="ml-1.5 text-accent">· generando…</span>}
            </p>
          </div>
          {/* En pantallas angostas los controles bajan a su propia fila; título y cerrar quedan arriba */}
          <div className="order-last flex w-full flex-wrap items-center gap-1.5 @3xl:order-none @3xl:w-auto">
            <span className="text-[11.5px] text-ctp-overlay1">Filas por tabla</span>
            <Stepper value={base} onChange={(v) => setBase(clampRows(v))} />
            {Object.keys(overrides).length > 0 && (
              <button type="button" onClick={() => setOverrides({})} title="Usar el mismo número en todas las tablas" className="rounded-md px-1.5 py-1 text-[11px] text-ctp-overlay1 hover:bg-fg/[0.06] hover:text-ctp-text">
                Igualar
              </button>
            )}
            <button type="button" onClick={() => setSeed((s) => s + 1)} className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg bg-fg/[0.06] px-2.5 text-[12.5px] font-medium transition hover:bg-fg/[0.1] active:scale-95 @3xl:ml-1.5">
              <Icon name="reset" className="size-3.5" />
              Otra muestra
            </button>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" title="Cerrar (Esc)" className="grid size-8 place-items-center rounded-lg text-ctp-overlay1 hover:bg-fg/[0.06] hover:text-ctp-text">
            <Icon name="x" className="size-4" />
          </button>
        </div>

        {res.warnings.length > 0 && (
          <ul className="shrink-0 space-y-0.5 border-b border-[var(--win-line)] bg-[#f59e0b]/[0.08] px-4 py-2 text-[11.5px] text-[#fbbf24] light:text-[#b45309]">
            {res.warnings.map((w) => (
              <li key={w} className="flex gap-1.5">
                <Icon name="info" className="mt-px size-3.5 shrink-0" />
                {w}
              </li>
            ))}
          </ul>
        )}

        <div className="flex min-h-0 flex-1 flex-col @3xl:flex-row">
          {/* Tablas en orden de inserción */}
          <nav aria-label="Tablas" className="flex shrink-0 gap-1 overflow-x-auto border-b border-[var(--win-line)] p-2 @3xl:w-60 @3xl:flex-col @3xl:overflow-y-auto @3xl:border-r @3xl:border-b-0">
            <p className="hidden px-2 pt-1 pb-1.5 text-[10.5px] font-semibold tracking-wide text-ctp-overlay1 uppercase @3xl:block">Orden de inserción</p>
            {res.tables.map((td, i) => {
              const on = td.table.id === active?.table.id;
              const custom = overrides[td.table.id] !== undefined;
              return (
                <div key={td.table.id} className={`group flex shrink-0 items-center gap-1 rounded-lg pr-1 transition-colors ${on ? "bg-accent/10" : "hover:bg-fg/[0.05]"}`}>
                  <button
                    type="button"
                    onClick={() => {
                      setSel(td.table.id);
                      setBack(null);
                      if (view === "sql" || view === "json") setView("tabla");
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2 py-1.5 pl-2 text-left"
                  >
                    <span className="w-4 shrink-0 text-right text-[10.5px] text-ctp-overlay0 tabular-nums">{i + 1}</span>
                    <span className="size-2 shrink-0 rounded-full" style={{ background: td.table.color }} />
                    <span className={`truncate text-[12.5px] ${on ? "font-semibold text-accent" : "font-medium"}`}>{td.table.name}</span>
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={MAX_ROWS}
                    value={overrides[td.table.id] ?? base}
                    onChange={(e) => {
                      const v = clampRows(e.target.valueAsNumber);
                      setOverrides((o) => ({ ...o, [td.table.id]: v }));
                    }}
                    title={td.rows.length < (overrides[td.table.id] ?? base) ? `Se generaron ${td.rows.length}` : "Filas de esta tabla"}
                    aria-label={`Filas de ${td.table.name}`}
                    className={`h-6 w-12 shrink-0 rounded-md bg-transparent px-1 text-right text-[11.5px] tabular-nums outline-none hover:bg-fg/[0.06] focus:bg-fg/[0.08] ${custom ? "font-semibold text-accent" : "text-ctp-overlay1"}`}
                  />
                </div>
              );
            })}
          </nav>

          {/* Vista */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div className="flex shrink-0 flex-wrap items-center gap-2 px-3 pt-3 pb-2">
              <Segmented
                value={view}
                onChange={setView}
                options={[
                  { id: "tabla", label: "Vista previa" },
                  { id: "sql", label: "SQL" },
                  { id: "json", label: "JSON" },
                  { id: "csv", label: "CSV" },
                ]}
              />
              {view === "sql" && <Segmented size="xs" value={dialect} onChange={setDialect} options={DIALECTS.map((d) => ({ id: d.id, label: d.label }))} />}
              <div className="ml-auto flex items-center gap-1">
                <CopyButton text={text} />
                <button
                  type="button"
                  onClick={() => download(text, file)}
                  className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-ctp-overlay1 transition-colors hover:bg-fg/[0.05] hover:text-ctp-text"
                >
                  <Icon name="download" className="size-3.5" />
                  {file}
                </button>
              </div>
            </div>

            {view === "tabla" && active ? (
              <>
                {back && back !== active.table.id && (
                  <button type="button" onClick={() => {
                      setSel(back);
                      setBack(null);
                    }} className="mx-3 mb-2 inline-flex w-fit items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] text-accent hover:bg-accent/10">
                    <Icon name="back" className="size-3.5" />
                    Volver a {res.tables.find((x) => x.table.id === back)?.table.name}
                  </button>
                )}
                <div ref={gridRef} className="mx-3 mb-3 min-h-0 flex-1 overflow-auto rounded-xl border border-[var(--win-line)]">
                  <Grid td={active} fks={fkCols.get(active.table.id)} flash={flash?.table === active.table.id ? flash.row : -1} onFollow={follow} />
                </div>
                <p className="shrink-0 px-4 pb-3 text-[11px] text-ctp-overlay1">
                  {active.rows.length > PREVIEW_ROWS ? `Mostrando ${PREVIEW_ROWS} de ${active.rows.length} filas; copiar y descargar incluyen todas. ` : ""}
                  Clic en un valor <span className="text-accent">azul</span> para ir a su fila en la tabla referenciada.
                </p>
              </>
            ) : (
              <>
                <pre className="mx-3 mb-2 min-h-0 flex-1 overflow-auto rounded-xl bg-[#1e1e2e] p-3 font-mono text-[11px] leading-relaxed text-[#cdd6f4] select-text">{shown.text}</pre>
                <p className="shrink-0 px-4 pb-3 text-[11px] text-ctp-overlay1">
                  {shown.cut ? `Vista recortada a ${TEXT_LINES.toLocaleString("es")} de ${shown.cut.toLocaleString("es")} líneas; copiar y descargar incluyen todo. ` : ""}
                  {view === "sql" && "En una transacción, en orden de dependencias; reajusta los contadores autoincrementales al final."}
                  {view === "json" && "Un arreglo de objetos por tabla, listo para mocks o seeds."}
                  {view === "csv" && `Solo la tabla ${active?.table.name}; elige otra en la lista.`}
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Stepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const btn = "grid size-7 place-items-center rounded-md text-ctp-overlay1 transition hover:bg-fg/[0.08] hover:text-ctp-text active:scale-90 disabled:opacity-30";
  return (
    <div className="flex items-center rounded-lg bg-fg/[0.05] p-0.5">
      <button type="button" className={btn} onClick={() => onChange(value <= 10 ? value - 1 : value - 10)} disabled={value <= 0} aria-label="Menos filas">
        <Icon name="minus" className="size-3.5" />
      </button>
      <input
        type="number"
        min={0}
        max={MAX_ROWS}
        value={value}
        onChange={(e) => onChange(e.target.valueAsNumber)}
        aria-label="Filas por tabla"
        className="h-7 w-12 bg-transparent text-center text-[12.5px] font-semibold tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      <button type="button" className={btn} onClick={() => onChange(value < 10 ? value + 1 : value + 10)} disabled={value >= MAX_ROWS} aria-label="Más filas">
        <Icon name="plus" className="size-3.5" />
      </button>
    </div>
  );
}

function Grid({ td, fks, flash, onFollow }: { td: TableData; fks?: Set<string>; flash: number; onFollow: (td: TableData, col: number, v: Cell) => void }) {
  const { table: t, rows } = td;
  if (!rows.length) return <p className="p-6 text-center text-[12.5px] text-ctp-overlay1">Esta tabla quedó sin filas.</p>;
  return (
    <table className="w-max min-w-full border-separate border-spacing-0 text-[11.5px]">
      <thead className="sticky top-0 z-10 bg-ctp-base">
        <tr>
          <th className="border-b border-[var(--win-line)] px-3 py-2 text-right font-normal text-ctp-overlay0">#</th>
          {t.columns.map((c) => (
            <th key={c.id} className="border-b border-[var(--win-line)] px-3 py-1.5 text-left align-bottom">
              <span className="flex items-center gap-1 font-semibold">
                {c.pk && <Icon name="key" className="size-3 text-[#f59e0b]" />}
                {fks?.has(c.id) && <Icon name="link" className="size-3 text-accent" />}
                {c.name}
              </span>
              <span className="block font-mono text-[10px] font-normal text-ctp-overlay0">{c.type || "—"}</span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="font-mono">
        {rows.slice(0, PREVIEW_ROWS).map((row, ri) => (
          <tr key={ri} data-row={ri} className={`transition-colors duration-500 ${ri === flash ? "bg-accent/20" : "hover:bg-fg/[0.04]"}`}>
            <td className="border-b border-fg/[0.05] px-3 py-1.5 text-right text-ctp-overlay0 tabular-nums">{ri + 1}</td>
            {row.map((v, ci) => {
              const c = t.columns[ci];
              const isFk = fks?.has(c.id) && v !== null;
              const num = typeof v === "number";
              return (
                <td key={ci} title={v === null ? "NULL" : formatCell(v, c)} className={`max-w-[280px] truncate border-b border-fg/[0.05] px-3 py-1.5 ${num ? "text-right tabular-nums" : ""}`}>
                  {v === null ? (
                    <span className="text-ctp-overlay0 italic">NULL</span>
                  ) : isFk ? (
                    <button type="button" onClick={() => onFollow(td, ci, v)} className="text-accent hover:underline">
                      {String(v)}
                    </button>
                  ) : typeof v === "boolean" ? (
                    <span className={v ? "text-ctp-green" : "text-ctp-overlay1"}>{String(v)}</span>
                  ) : (
                    formatCell(v, c)
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

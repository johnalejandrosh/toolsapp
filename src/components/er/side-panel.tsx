"use client";

import { useDeferredValue, useMemo, useRef, useState } from "react";
import { CopyButton } from "@/components/ui/copy-button";
import { Icon } from "@/components/ui/icons";
import { toDbml, toMermaid, toSql } from "@/lib/er/generate";
import { cardinality, DIALECTS, relationLabel, type Dialect, type Schema } from "@/lib/er/model";
import { parseSql } from "@/lib/er/parse-sql";
import { SAMPLES } from "@/lib/er/samples";
import { download, inputCls, Segmented } from "./ui";

export type PanelTab = "sql" | "tablas" | "exportar";
type Format = "sql" | "dbml" | "mermaid" | "json";

type Props = {
  tab: PanelTab;
  setTab: (t: PanelTab) => void;
  schema: Schema;
  sql: string;
  setSql: (s: string) => void;
  dialect: Dialect;
  setDialect: (d: Dialect) => void;
  onApply: (sql: string, mode: "replace" | "merge") => void;
  onLoadSample: (id: string) => void;
  onFocusTable: (id: string) => void;
  onSelectRelation: (id: string) => void;
  onExportImage: (f: "png" | "svg") => void;
  onOpenFile: (f: File) => void;
  onClear: () => void;
  onSimulate: () => void;
  onClose: () => void;
  sqlRef: React.RefObject<HTMLTextAreaElement | null>;
};

export function SidePanel(p: Props) {
  return (
    <aside className="absolute inset-y-0 left-0 z-30 flex w-[min(360px,100%)] animate-drop flex-col border-r border-[var(--win-line)] bg-ctp-base shadow-2xl @4xl:relative @4xl:z-auto @4xl:shadow-none">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-[var(--win-line)] px-3">
        <Segmented
          value={p.tab}
          onChange={p.setTab}
          options={[
            { id: "sql", label: "SQL" },
            { id: "tablas", label: `Tablas · ${p.schema.tables.length}` },
            { id: "exportar", label: "Exportar" },
          ]}
        />
        <button type="button" onClick={p.onClose} aria-label="Cerrar panel" className="ml-auto grid size-7 place-items-center rounded-lg text-ctp-overlay1 hover:bg-fg/[0.06] hover:text-ctp-text">
          <Icon name="sidebar" className="size-4" />
        </button>
      </div>
      <div key={p.tab} className="flex min-h-0 flex-1 animate-fade flex-col">
        {p.tab === "sql" && <SqlTab {...p} />}
        {p.tab === "tablas" && <TablesTab {...p} />}
        {p.tab === "exportar" && <ExportTab {...p} />}
      </div>
    </aside>
  );
}

// ── SQL ──────────────────────────────────────────────────────────────────
function SqlTab({ sql, setSql, onApply, onLoadSample, onOpenFile, onClear, sqlRef, schema }: Props) {
  const deferred = useDeferredValue(sql);
  const parsed = useMemo(() => (deferred.trim() ? parseSql(deferred) : null), [deferred]);
  const gutter = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const lines = sql.split("\n").length;
  const warnLines = new Set(parsed?.warnings.map((w) => w.line));

  const goTo = (line: number) => {
    const ta = sqlRef.current;
    if (!ta) return;
    const parts = sql.split("\n");
    const start = parts.slice(0, line - 1).reduce((a, l) => a + l.length + 1, 0);
    ta.focus();
    ta.setSelectionRange(start, start + (parts[line - 1]?.length ?? 0));
    ta.scrollTop = Math.max(0, (line - 4) * 19);
  };

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 px-3 py-2.5">
        <select value="" onChange={(e) => e.target.value && onLoadSample(e.target.value)} className={`${inputCls} h-7 w-auto flex-1 text-[12px]`} aria-label="Cargar ejemplo">
          <option value="">Cargar un ejemplo…</option>
          {SAMPLES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} · {s.hint}
            </option>
          ))}
        </select>
        <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-fg/[0.06] px-2.5 text-[12px] font-medium hover:bg-fg/[0.1]">
          <Icon name="upload" className="size-3.5" />
          Abrir .sql
        </button>
        <input ref={fileRef} type="file" accept=".sql,.ddl,.txt,.json" className="hidden" onChange={(e) => e.target.files?.[0] && onOpenFile(e.target.files[0])} />
      </div>

      <div className="relative mx-3 flex min-h-0 flex-1 overflow-hidden rounded-xl border border-fg/[0.1] bg-ctp-mantle focus-within:border-accent">
        <div ref={gutter} aria-hidden className="w-9 shrink-0 overflow-hidden border-r border-fg/[0.06] py-2.5 text-right font-mono text-[10.5px] leading-[19px] text-ctp-overlay0 select-none">
          {Array.from({ length: lines }, (_, i) => (
            <div key={i} className={`pr-1.5 ${warnLines.has(i + 1) ? "bg-[#f59e0b]/15 font-bold text-[#d97706]" : ""}`}>
              {i + 1}
            </div>
          ))}
        </div>
        <textarea
          ref={sqlRef}
          value={sql}
          onChange={(e) => setSql(e.target.value)}
          onScroll={(e) => gutter.current && (gutter.current.scrollTop = e.currentTarget.scrollTop)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              onApply(sql, "replace");
            }
            if (e.key === "Tab") {
              e.preventDefault();
              const ta = e.currentTarget;
              const { selectionStart: a, selectionEnd: b } = ta;
              setSql(sql.slice(0, a) + "  " + sql.slice(b));
              requestAnimationFrame(() => ta.setSelectionRange(a + 2, a + 2));
            }
          }}
          spellCheck={false}
          wrap="off"
          placeholder={"Pega aquí tu SQL:\n\nCREATE TABLE clientes (\n  id serial PRIMARY KEY,\n  nombre text NOT NULL\n);\n\nCREATE TABLE pedidos (\n  id serial PRIMARY KEY,\n  cliente_id int REFERENCES clientes(id)\n);"}
          className="min-w-0 flex-1 resize-none bg-transparent px-2.5 py-2.5 font-mono text-[11.5px] leading-[19px] text-ctp-text outline-none placeholder:text-ctp-overlay0"
        />
      </div>

      <div className="shrink-0 space-y-2.5 px-3 py-3">
        {parsed && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-ctp-overlay1">
            <span>
              <b className="font-semibold text-ctp-text tabular-nums">{parsed.schema.tables.length}</b> tablas
            </span>
            <span>
              <b className="font-semibold text-ctp-text tabular-nums">{parsed.schema.relations.length}</b> relaciones
            </span>
            <span>
              <b className="font-semibold text-ctp-text tabular-nums">{parsed.schema.tables.reduce((a, t) => a + t.columns.length, 0)}</b> columnas
            </span>
            {parsed.warnings.length > 0 && <span className="font-medium text-[#d97706]">{parsed.warnings.length} avisos</span>}
          </div>
        )}
        {!!parsed?.warnings.length && (
          <ul className="max-h-28 space-y-0.5 overflow-y-auto rounded-xl bg-[#f59e0b]/[0.08] p-1.5">
            {parsed.warnings.map((w, i) => (
              <li key={i}>
                <button type="button" onClick={() => goTo(w.line)} className="flex w-full gap-2 rounded-lg px-2 py-1 text-left text-[11.5px] hover:bg-[#f59e0b]/10">
                  <span className="shrink-0 font-mono text-[#d97706]">L{w.line}</span>
                  <span className="text-ctp-subtext1">{w.message}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            disabled={!parsed?.schema.tables.length}
            onClick={() => onApply(sql, "replace")}
            title="⌘/Ctrl + Enter"
            className="inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-xl bg-accent text-[13px] font-semibold text-white shadow-sm transition hover:brightness-110 active:scale-[0.98] disabled:opacity-40"
          >
            <Icon name="diagram" className="size-4" />
            Dibujar diagrama
          </button>
          <button
            type="button"
            disabled={!parsed?.schema.tables.length || !schema.tables.length}
            onClick={() => onApply(sql, "merge")}
            title="Suma estas tablas al diagrama actual (las del mismo nombre se reemplazan)"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-fg/[0.07] px-3 text-[12.5px] font-medium transition hover:bg-fg/[0.11] active:scale-[0.98] disabled:opacity-40"
          >
            <Icon name="plus" className="size-4" />
            Agregar
          </button>
        </div>
        <div className="flex items-start gap-2">
          <p className="flex-1 text-[11px] leading-snug text-ctp-overlay1">PostgreSQL, MySQL, SQLite y SQL Server (incluye dumps). Las tablas que ya existen conservan su posición y color.</p>
          {schema.tables.length > 0 && (
            <button type="button" onClick={onClear} className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] text-ctp-overlay1 hover:bg-[#e5484d]/10 hover:text-[#e5484d]">
              Vaciar diagrama
            </button>
          )}
        </div>
      </div>
    </>
  );
}

// ── Tablas ───────────────────────────────────────────────────────────────
function TablesTab({ schema, onFocusTable, onSelectRelation }: Props) {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const tables = schema.tables.filter((t) => !needle || t.name.toLowerCase().includes(needle) || t.columns.some((c) => c.name.toLowerCase().includes(needle)));
  const relCount = (id: string) => schema.relations.filter((r) => r.fromTable === id || r.toTable === id).length;
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2.5">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrar tablas o columnas…" className={`${inputCls} mb-2`} onKeyDown={(e) => e.stopPropagation()} />
      <ul className="space-y-0.5">
        {tables.map((t) => (
          <li key={t.id}>
            <button type="button" onClick={() => onFocusTable(t.id)} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition hover:bg-fg/[0.05]">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: t.color }} />
              <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium">{t.name}</span>
              <span className="text-[11px] text-ctp-overlay1 tabular-nums">{t.columns.length} col</span>
              {relCount(t.id) > 0 && <span className="rounded bg-accent/10 px-1.5 text-[10.5px] font-semibold text-accent tabular-nums">{relCount(t.id)} rel</span>}
            </button>
          </li>
        ))}
      </ul>
      {!schema.tables.length && <p className="py-6 text-center text-[12px] text-ctp-overlay1">Aún no hay tablas.</p>}
      {schema.relations.length > 0 && (
        <>
          <h4 className="mt-4 mb-1.5 px-2 text-[11px] font-semibold tracking-wide text-ctp-overlay1 uppercase">Relaciones · {schema.relations.length}</h4>
          <ul className="space-y-0.5">
            {schema.relations.map((r) => {
              const l = relationLabel(schema, r);
              return (
                <li key={r.id}>
                  <button type="button" onClick={() => onSelectRelation(r.id)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left font-mono text-[11px] transition hover:bg-fg/[0.05]">
                    <span className="min-w-0 flex-1 truncate">
                      {l.from} <span className="text-ctp-overlay1">→</span> {l.to}
                    </span>
                    <span className="rounded bg-fg/[0.07] px-1.5 py-px font-sans text-[10px] font-bold text-ctp-overlay1">{cardinality(schema, r).label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

// ── Exportar ─────────────────────────────────────────────────────────────
function ExportTab({ schema, dialect, setDialect, setSql, setTab, onExportImage, onSimulate }: Props) {
  const [format, setFormat] = useState<Format>("sql");
  const text = useMemo(() => {
    if (format === "sql") return toSql(schema, dialect);
    if (format === "dbml") return toDbml(schema);
    if (format === "mermaid") return toMermaid(schema);
    return JSON.stringify({ app: "toolbox-er", version: 1, dialect, schema }, null, 2);
  }, [schema, dialect, format]);
  const ext = { sql: "sql", dbml: "dbml", mermaid: "mmd", json: "json" }[format];
  const empty = !schema.tables.length;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 px-3 py-3">
      <div>
        <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-ctp-overlay1 uppercase">Imagen</p>
        <div className="grid grid-cols-2 gap-2">
          {(["png", "svg"] as const).map((f) => (
            <button
              key={f}
              type="button"
              disabled={empty}
              onClick={() => onExportImage(f)}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-xl bg-fg/[0.06] text-[12.5px] font-medium transition hover:bg-fg/[0.1] active:scale-[0.98] disabled:opacity-40"
            >
              <Icon name="image" className="size-4" />
              {f.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      <button
        type="button"
        disabled={empty}
        onClick={onSimulate}
        className="flex items-center gap-2.5 rounded-xl bg-accent/[0.08] px-3 py-2.5 text-left transition hover:bg-accent/[0.13] active:scale-[0.99] disabled:opacity-40"
      >
        <Icon name="dice" className="size-4 shrink-0 text-accent" />
        <span className="min-w-0 flex-1">
          <span className="block text-[12.5px] font-semibold text-accent">Datos de prueba</span>
          <span className="block text-[11px] text-ctp-overlay1">INSERT, JSON o CSV que respetan las relaciones</span>
        </span>
      </button>

      <div className="flex min-h-0 flex-1 flex-col">
        <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-ctp-overlay1 uppercase">Código</p>
        <Segmented
          value={format}
          onChange={setFormat}
          options={[
            { id: "sql", label: "SQL" },
            { id: "dbml", label: "DBML" },
            { id: "mermaid", label: "Mermaid" },
            { id: "json", label: "JSON" },
          ]}
        />
        {format === "sql" && (
          <div className="mt-2">
            <Segmented size="xs" value={dialect} onChange={setDialect} options={DIALECTS.map((d) => ({ id: d.id, label: d.label }))} />
          </div>
        )}
        <pre className="mt-2 min-h-0 flex-1 overflow-auto rounded-xl bg-[#1e1e2e] p-3 font-mono text-[11px] leading-relaxed text-[#cdd6f4] select-text">{empty ? "-- El diagrama está vacío" : text}</pre>
        <div className="mt-2 flex flex-wrap items-center gap-1">
          <CopyButton text={text} />
          <button
            type="button"
            onClick={() => download(text, `diagrama.${ext}`)}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-ctp-overlay1 transition-colors hover:bg-fg/[0.05] hover:text-ctp-text"
          >
            <Icon name="download" className="size-3.5" />
            Descargar .{ext}
          </button>
          {format === "sql" && (
            <button
              type="button"
              onClick={() => {
                setSql(text);
                setTab("sql");
              }}
              className="ml-auto inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-accent hover:bg-accent/10"
            >
              <Icon name="pencil" className="size-3.5" />
              Editar como SQL
            </button>
          )}
        </div>
        <p className="mt-1.5 text-[11px] leading-snug text-ctp-overlay1">
          {format === "dbml" && "Pégalo en dbdiagram.io o úsalo con la CLI de DBML."}
          {format === "mermaid" && "Funciona en README de GitHub, wikis de Azure DevOps y Notion."}
          {format === "json" && "Guarda el diagrama con posiciones y colores; ábrelo luego con “Abrir .sql” en la pestaña SQL."}
          {format === "sql" && "Las tablas salen en orden de dependencias; los ciclos se resuelven con ALTER TABLE."}
        </p>
      </div>
    </div>
  );
}

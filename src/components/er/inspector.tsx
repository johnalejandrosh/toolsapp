"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icons";
import {
  addFkColumn,
  addRelation,
  cardinality,
  colById,
  duplicateTable,
  FK_ACTIONS,
  freeName,
  newColumn,
  relationLabel,
  removeColumn,
  removeTable,
  TABLE_COLORS,
  tableById,
  updateColumn,
  updateTable,
  type Column,
  type Dialect,
  type FkAction,
  type Relation,
  type Schema,
  type Table,
} from "@/lib/er/model";
import type { Selection } from "./canvas";
import { Field, inputCls, Section, selectCls, Segmented, Toggle } from "./ui";

const TYPES: Record<Dialect, string[]> = {
  postgres: ["integer", "bigint", "smallint", "serial", "bigserial", "uuid", "text", "varchar(255)", "char(10)", "boolean", "numeric(12,2)", "real", "double precision", "date", "timestamp", "timestamptz", "time", "interval", "jsonb", "json", "bytea", "inet", "text[]"],
  mysql: ["INT", "INT UNSIGNED", "BIGINT", "TINYINT(1)", "SMALLINT", "DECIMAL(12,2)", "FLOAT", "DOUBLE", "VARCHAR(255)", "CHAR(36)", "TEXT", "LONGTEXT", "DATE", "DATETIME", "TIMESTAMP", "TIME", "JSON", "BLOB", "BOOLEAN", "ENUM('a','b')"],
  sqlite: ["INTEGER", "TEXT", "REAL", "BLOB", "NUMERIC"],
  sqlserver: ["INT", "BIGINT", "SMALLINT", "BIT", "DECIMAL(18,2)", "MONEY", "FLOAT", "NVARCHAR(255)", "NVARCHAR(MAX)", "VARCHAR(255)", "CHAR(10)", "DATE", "DATETIME2", "TIME", "UNIQUEIDENTIFIER", "VARBINARY(MAX)"],
};

type Api = {
  schema: Schema;
  dialect: Dialect;
  set: (fn: (s: Schema) => Schema) => void;
  begin: () => void;
  end: () => void;
  onSelect: (s: Selection) => void;
  onFocusTable: (id: string) => void;
};

/** Props para inputs de texto: escribir es un solo paso de deshacer. */
const editProps = (api: Api) => ({ onFocus: api.begin, onBlur: api.end });

export function Inspector({ api, selection, focusName, onClose }: { api: Api; selection: Selection; focusName: number; onClose: () => void }) {
  const table = selection?.kind === "table" ? tableById(api.schema, selection.id) : undefined;
  const rel = selection?.kind === "relation" ? api.schema.relations.find((r) => r.id === selection.id) : undefined;
  if (!table && !rel) return null;
  return (
    <aside
      key={selection?.kind + (table?.id ?? rel?.id ?? "")}
      className="absolute top-3 right-3 bottom-3 z-20 flex w-[min(340px,calc(100%-24px))] animate-drop flex-col overflow-hidden rounded-2xl border border-[var(--win-line)] bg-ctp-base/95 shadow-2xl backdrop-blur-xl"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") {
          (document.activeElement as HTMLElement | null)?.blur();
          onClose();
        }
      }}
    >
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-[var(--win-line)] px-4">
        <Icon name={table ? "table" : "link"} className="size-4 text-accent" />
        <span className="flex-1 text-[11px] font-semibold tracking-wide text-ctp-overlay1 uppercase">{table ? "Tabla" : "Relación"}</span>
        <button type="button" onClick={onClose} aria-label="Cerrar inspector" className="grid size-7 place-items-center rounded-lg text-ctp-overlay1 hover:bg-fg/[0.06] hover:text-ctp-text">
          <Icon name="x" className="size-4" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">{table ? <TableInspector api={api} t={table} focusName={focusName} /> : <RelationInspector api={api} r={rel!} />}</div>
    </aside>
  );
}

// ── Tabla ────────────────────────────────────────────────────────────────
function TableInspector({ api, t, focusName }: { api: Api; t: Table; focusName: number }) {
  const nameRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [focusCol, setFocusCol] = useState<string | null>(null);
  const { schema, set } = api;

  useEffect(() => {
    if (focusName) {
      nameRef.current?.focus();
      nameRef.current?.select();
    }
  }, [focusName]);

  const patch = (p: Partial<Table>) => set((s) => updateTable(s, t.id, (x) => ({ ...x, ...p })));
  const addColumn = () => {
    const col = newColumn({ name: freeName("columna", t.columns.map((c) => c.name)), type: TYPES[api.dialect][api.dialect === "sqlite" ? 1 : 7] ?? "text" });
    set((s) => updateTable(s, t.id, (x) => ({ ...x, columns: [...x.columns, col] })));
    setOpen(col.id);
    setFocusCol(col.id);
  };
  const move = (id: string, d: -1 | 1) =>
    set((s) =>
      updateTable(s, t.id, (x) => {
        const i = x.columns.findIndex((c) => c.id === id);
        const j = i + d;
        if (i < 0 || j < 0 || j >= x.columns.length) return x;
        const cols = [...x.columns];
        [cols[i], cols[j]] = [cols[j], cols[i]];
        return { ...x, columns: cols };
      }),
    );

  const rels = schema.relations.filter((r) => r.fromTable === t.id || r.toTable === t.id);
  const others = schema.tables.filter((x) => x.id !== t.id && x.columns.some((c) => c.pk));

  return (
    <>
      <div className="space-y-3 px-4 py-3.5">
        <input
          ref={nameRef}
          value={t.name}
          onChange={(e) => patch({ name: e.target.value.replace(/\s+/g, "_") })}
          {...editProps(api)}
          aria-label="Nombre de la tabla"
          spellCheck={false}
          className="h-10 w-full rounded-xl border border-transparent bg-fg/[0.05] px-3 text-[16px] font-semibold tracking-tight outline-none transition-colors hover:border-fg/[0.1] focus:border-accent"
        />
        <div className="flex flex-wrap items-center gap-1.5">
          {TABLE_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Color ${c}`}
              onClick={() => patch({ color: c })}
              className={`size-5 rounded-full transition-transform hover:scale-110 ${t.color === c ? "ring-2 ring-offset-2 ring-offset-ctp-base" : ""}`}
              style={{ background: c, ["--tw-ring-color" as string]: c }}
            />
          ))}
        </div>
        <textarea
          value={t.comment ?? ""}
          onChange={(e) => patch({ comment: e.target.value || undefined })}
          {...editProps(api)}
          rows={2}
          placeholder="Descripción de la tabla (opcional)"
          className={`${inputCls} h-auto resize-none py-2 leading-snug`}
        />
      </div>

      <Section
        title={`Columnas · ${t.columns.length}`}
        action={
          <button type="button" onClick={addColumn} className="inline-flex items-center gap-1 rounded-lg bg-accent/10 px-2 py-1 text-[11.5px] font-semibold text-accent transition hover:bg-accent/15 active:scale-95">
            <Icon name="plus" className="size-3.5" />
            Columna
          </button>
        }
      >
        <datalist id={`er-types-${api.dialect}`}>
          {TYPES[api.dialect].map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
        <div className="-mx-1.5 space-y-0.5">
          {t.columns.map((c, i) => (
            <ColumnRow
              key={c.id}
              api={api}
              t={t}
              c={c}
              first={i === 0}
              last={i === t.columns.length - 1}
              open={open === c.id}
              autoFocus={focusCol === c.id}
              onToggle={() => setOpen((o) => (o === c.id ? null : c.id))}
              onMove={(d) => move(c.id, d)}
            />
          ))}
        </div>
        {!t.columns.length && <p className="py-2 text-center text-[12px] text-ctp-overlay1">Sin columnas. Agrega la primera.</p>}
      </Section>

      <Section title={`Relaciones · ${rels.length}`}>
        <div className="space-y-1">
          {rels.map((r) => {
            const l = relationLabel(schema, r);
            const out = r.fromTable === t.id;
            const self = r.fromTable === r.toTable;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => api.onSelect({ kind: "relation", id: r.id })}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] transition hover:bg-fg/[0.05]"
              >
                <Icon name="link" className={`size-3.5 shrink-0 ${out ? "text-accent" : "text-ctp-overlay1"}`} />
                <span className="min-w-0 flex-1 truncate font-mono text-[11.5px]">
                  {out || self ? (
                    <>
                      {l.fc} <span className="text-ctp-overlay1">→</span> {l.toTable}.{l.tc}
                    </>
                  ) : (
                    <>
                      <span className="text-ctp-overlay1">←</span> {l.fromTable}.{l.fc}
                    </>
                  )}
                </span>
                <span className="rounded bg-fg/[0.07] px-1.5 py-px text-[10px] font-bold text-ctp-overlay1">{cardinality(schema, r).label}</span>
              </button>
            );
          })}
          {!rels.length && <p className="text-[12px] text-ctp-overlay1">Esta tabla no se relaciona con ninguna.</p>}
        </div>
        {others.length > 0 && (
          <div className="mt-3">
            <Field label="Referenciar otra tabla (crea la columna FK)">
              <select
                value=""
                onChange={(e) => {
                  const id = e.target.value;
                  if (!id) return;
                  // Los ids se generan fuera del updater (React puede llamarlo dos veces)
                  const r = addFkColumn(schema, t.id, id);
                  if (r.id) set(() => r.schema);
                }}
                className={selectCls}
              >
                <option value="">Elegir tabla…</option>
                {others.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}
        <NewRelation api={api} t={t} />
      </Section>

      <div className="flex gap-2 border-t border-[var(--win-line)] px-4 py-3.5">
        <button
          type="button"
          onClick={() => {
            const r = duplicateTable(schema, t.id);
            if (!r.id) return;
            set(() => r.schema);
            api.onSelect({ kind: "table", id: r.id });
          }}
          className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-fg/[0.06] text-[12px] font-medium transition hover:bg-fg/[0.1] active:scale-95"
        >
          <Icon name="copy" className="size-3.5" />
          Duplicar
        </button>
        <button
          type="button"
          onClick={() => {
            set((s) => removeTable(s, t.id));
            api.onSelect(null);
          }}
          className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#e5484d]/10 text-[12px] font-medium text-[#e5484d] transition hover:bg-[#e5484d]/15 active:scale-95"
        >
          <Icon name="trash" className="size-3.5" />
          Eliminar tabla
        </button>
      </div>
    </>
  );
}

function ColumnRow({
  api,
  t,
  c,
  first,
  last,
  open,
  autoFocus,
  onToggle,
  onMove,
}: {
  api: Api;
  t: Table;
  c: Column;
  first: boolean;
  last: boolean;
  open: boolean;
  autoFocus: boolean;
  onToggle: () => void;
  onMove: (d: -1 | 1) => void;
}) {
  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus) {
      nameRef.current?.focus();
      nameRef.current?.select();
    }
  }, [autoFocus]);
  const up = (p: Partial<Column>) => api.set((s) => updateColumn(s, t.id, c.id, p));
  const fk = api.schema.relations.find((r) => r.fromTable === t.id && r.fromColumns.includes(c.id));
  const target = fk && tableById(api.schema, fk.toTable);

  return (
    <div className={`rounded-xl transition-colors ${open ? "bg-fg/[0.04]" : "hover:bg-fg/[0.03]"}`}>
      <div className="flex items-center gap-1 px-1.5 py-1">
        <button
          type="button"
          onClick={() => up({ pk: !c.pk })}
          title={c.pk ? "Quitar de la llave primaria" : "Marcar como llave primaria"}
          aria-label="Llave primaria"
          aria-pressed={c.pk}
          className={`grid size-7 shrink-0 place-items-center rounded-lg transition ${c.pk ? "bg-[#f59e0b]/15 text-[#f59e0b]" : fk ? "text-accent hover:bg-fg/[0.06]" : "text-ctp-overlay0 hover:bg-fg/[0.06] hover:text-ctp-text"}`}
        >
          <Icon name={c.pk || !fk ? "key" : "link"} className="size-3.5" />
        </button>
        <input
          ref={nameRef}
          value={c.name}
          onChange={(e) => up({ name: e.target.value.replace(/\s+/g, "_") })}
          {...editProps(api)}
          aria-label="Nombre de la columna"
          spellCheck={false}
          className="h-7 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 text-[12.5px] font-medium outline-none hover:border-fg/[0.08] focus:border-accent focus:bg-ctp-mantle"
        />
        <input
          value={c.type}
          onChange={(e) => up({ type: e.target.value })}
          {...editProps(api)}
          list={`er-types-${api.dialect}`}
          aria-label="Tipo de dato"
          spellCheck={false}
          className="h-7 w-[104px] shrink-0 rounded-md border border-transparent bg-transparent px-1.5 font-mono text-[11px] text-ctp-subtext1 outline-none hover:border-fg/[0.08] focus:border-accent focus:bg-ctp-mantle"
        />
        <button type="button" onClick={onToggle} aria-label="Más opciones" aria-expanded={open} className="grid size-7 shrink-0 place-items-center rounded-lg text-ctp-overlay1 hover:bg-fg/[0.06] hover:text-ctp-text">
          <Icon name="chevron" className={`size-3.5 transition-transform ${open ? "-rotate-90" : "rotate-90"}`} />
        </button>
      </div>
      {open && (
        <div className="animate-fade space-y-2.5 px-2.5 pt-1 pb-3">
          <div className="flex flex-wrap gap-1.5">
            <Toggle label="PK" on={c.pk} onChange={(v) => up({ pk: v })} title="Llave primaria" />
            <Toggle label="NOT NULL" on={c.notNull || c.pk} onChange={(v) => up({ notNull: v })} title="Obligatoria" />
            <Toggle label="UNIQUE" on={c.unique} onChange={(v) => up({ unique: v })} title="Valores únicos" />
            <Toggle label="AUTO INC" on={c.autoIncrement} onChange={(v) => up({ autoIncrement: v })} title="Autoincremental / identity" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Default">
              <input value={c.default ?? ""} onChange={(e) => up({ default: e.target.value || undefined })} {...editProps(api)} placeholder="now(), 0, 'x'…" spellCheck={false} className={`${inputCls} font-mono text-[11.5px]`} />
            </Field>
            <Field label="Comentario">
              <input value={c.comment ?? ""} onChange={(e) => up({ comment: e.target.value || undefined })} {...editProps(api)} placeholder="Opcional" className={inputCls} />
            </Field>
          </div>
          <Field label="Check">
            <input
              value={c.check ?? ""}
              onChange={(e) => up({ check: e.target.value || undefined })}
              {...editProps(api)}
              placeholder={`${c.name} > 0  ·  ${c.name} IN ('a', 'b')`}
              spellCheck={false}
              className={`${inputCls} font-mono text-[11.5px]`}
            />
          </Field>
          {fk && target && (
            <button type="button" onClick={() => api.onSelect({ kind: "relation", id: fk.id })} className="flex w-full items-center gap-1.5 rounded-lg bg-accent/[0.08] px-2.5 py-1.5 text-left text-[11.5px] text-accent hover:bg-accent/[0.12]">
              <Icon name="link" className="size-3.5" />
              Referencia a <b className="font-mono font-semibold">{target.name}.{relationLabel(api.schema, fk).tc}</b>
            </button>
          )}
          <div className="flex items-center gap-1">
            <button type="button" disabled={first} onClick={() => onMove(-1)} className="rounded-md px-2 py-1 text-[11.5px] text-ctp-overlay1 hover:bg-fg/[0.06] hover:text-ctp-text disabled:opacity-30">
              ↑ Subir
            </button>
            <button type="button" disabled={last} onClick={() => onMove(1)} className="rounded-md px-2 py-1 text-[11.5px] text-ctp-overlay1 hover:bg-fg/[0.06] hover:text-ctp-text disabled:opacity-30">
              ↓ Bajar
            </button>
            <button type="button" onClick={() => api.set((s) => removeColumn(s, t.id, c.id))} className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium text-[#e5484d] hover:bg-[#e5484d]/10">
              <Icon name="trash" className="size-3.5" />
              Eliminar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function NewRelation({ api, t }: { api: Api; t: Table }) {
  const [open, setOpen] = useState(false);
  const [col, setCol] = useState("");
  const [to, setTo] = useState("");
  const [toCol, setToCol] = useState("");
  const target = tableById(api.schema, to);
  const targetCols = target?.columns ?? [];
  const resolvedToCol = toCol || targetCols.find((c) => c.pk)?.id || "";

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-2 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-medium text-accent hover:bg-accent/10">
        <Icon name="plus" className="size-3.5" />
        Relación con una columna existente
      </button>
    );
  return (
    <div className="mt-3 animate-fade space-y-2 rounded-xl border border-[var(--win-line)] p-2.5">
      <Field label="Columna de esta tabla (FK)">
        <select value={col} onChange={(e) => setCol(e.target.value)} className={selectCls}>
          <option value="">Elegir…</option>
          {t.columns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Referencia a">
          <select
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setToCol("");
            }}
            className={selectCls}
          >
            <option value="">Tabla…</option>
            {api.schema.tables.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Columna">
          <select value={resolvedToCol} onChange={(e) => setToCol(e.target.value)} disabled={!target} className={selectCls}>
            {targetCols.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.pk ? " (PK)" : ""}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="flex justify-end gap-1.5">
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-2.5 py-1 text-[12px] text-ctp-overlay1 hover:bg-fg/[0.06]">
          Cancelar
        </button>
        <button
          type="button"
          disabled={!col || !to || !resolvedToCol}
          onClick={() => {
            const r = addRelation(api.schema, t.id, col, to, resolvedToCol);
            setOpen(false);
            if (!r.id) return;
            api.set(() => r.schema);
            api.onSelect({ kind: "relation", id: r.id });
          }}
          className="rounded-lg bg-accent px-3 py-1 text-[12px] font-semibold text-white transition hover:brightness-110 active:scale-95 disabled:opacity-40"
        >
          Crear relación
        </button>
      </div>
    </div>
  );
}

// ── Relación ─────────────────────────────────────────────────────────────
function RelationInspector({ api, r }: { api: Api; r: Relation }) {
  const { schema, set } = api;
  const ft = tableById(schema, r.fromTable);
  const tt = tableById(schema, r.toTable);
  const { one, optional } = cardinality(schema, r);
  const l = relationLabel(schema, r);
  const single = r.fromColumns.length === 1;
  const patch = (p: Partial<Relation>) => set((s) => ({ ...s, relations: s.relations.map((x) => (x.id === r.id ? { ...x, ...p } : x)) }));
  const setFromCols = (p: Partial<Column>) => set((s) => r.fromColumns.reduce((acc, id) => updateColumn(acc, r.fromTable, id, p), s));

  return (
    <>
      <div className="px-4 py-4">
        <div className="flex items-stretch gap-2">
          <TableChip t={ft} cols={l.fc} onClick={() => ft && api.onFocusTable(ft.id)} label="tiene la FK" />
          <div className="flex flex-col items-center justify-center text-accent">
            <span className="rounded-full bg-accent px-2 py-0.5 text-[10.5px] font-bold text-white">{one ? "1:1" : "N:1"}</span>
            <span className="text-lg leading-none">→</span>
          </div>
          <TableChip t={tt} cols={l.tc} onClick={() => tt && api.onFocusTable(tt.id)} label="referenciada" />
        </div>
        <p className="mt-3 text-[12px] leading-relaxed text-ctp-subtext1">
          {one ? "Cada" : "Muchos"} <b className="font-semibold text-ctp-text">{l.fromTable}</b> {one ? "tiene" : "pueden tener"} {optional ? "cero o un" : "exactamente un"} <b className="font-semibold text-ctp-text">{l.toTable}</b>
          {one ? ", y cada uno de esos tiene como máximo uno." : "."}
        </p>
      </div>

      <Section title="Columnas">
        <div className="grid grid-cols-2 gap-2">
          <Field label={`${ft?.name ?? "?"} (FK)`}>
            {single ? (
              <select value={r.fromColumns[0]} onChange={(e) => patch({ fromColumns: [e.target.value] })} className={selectCls}>
                {ft?.columns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            ) : (
              <p className="font-mono text-[12px]">{l.fc}</p>
            )}
          </Field>
          <Field label="Tabla referenciada">
            <select
              value={r.toTable}
              onChange={(e) => {
                const nt = tableById(schema, e.target.value);
                const pk = nt?.columns.filter((c) => c.pk) ?? [];
                patch({ toTable: e.target.value, toColumns: (pk.length === r.fromColumns.length ? pk : nt?.columns.slice(0, r.fromColumns.length) ?? []).map((c) => c.id) });
              }}
              className={selectCls}
            >
              {schema.tables.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </Field>
          {single && (
            <Field label="Columna referenciada">
              <select value={r.toColumns[0]} onChange={(e) => patch({ toColumns: [e.target.value] })} className={selectCls}>
                {tt?.columns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.pk ? " (PK)" : ""}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
      </Section>

      <Section title="Cardinalidad">
        <div className="space-y-2.5">
          <Segmented
            value={one ? "one" : "many"}
            onChange={(v) => setFromCols({ unique: v === "one" })}
            options={[
              { id: "many", label: "Muchos a uno (N:1)" },
              { id: "one", label: "Uno a uno (1:1)" },
            ]}
          />
          <label className="flex items-center gap-2 text-[12.5px]">
            <input type="checkbox" checked={optional} onChange={(e) => setFromCols({ notNull: !e.target.checked })} className="size-4 accent-[var(--os-accent)]" />
            Opcional: la FK admite NULL
          </label>
          {colById(ft, r.fromColumns[0])?.pk && one && <p className="text-[11.5px] text-ctp-overlay1">La FK también es la llave primaria: relación 1:1 obligatoria.</p>}
        </div>
      </Section>

      <Section title="Al borrar / actualizar el padre">
        <div className="grid grid-cols-2 gap-2">
          {(["onDelete", "onUpdate"] as const).map((k) => (
            <Field key={k} label={k === "onDelete" ? "ON DELETE" : "ON UPDATE"}>
              <select value={r[k] ?? "NO ACTION"} onChange={(e) => patch({ [k]: e.target.value === "NO ACTION" ? undefined : (e.target.value as FkAction) })} className={selectCls}>
                {FK_ACTIONS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </Field>
          ))}
        </div>
        {r.onDelete === "SET NULL" && !optional && <p className="mt-2 text-[11.5px] text-[#d97706]">SET NULL necesita que la FK admita NULL: marca “Opcional”.</p>}
      </Section>

      <Section title="Nombre de la restricción">
        <input value={r.name ?? ""} onChange={(e) => patch({ name: e.target.value || undefined })} {...editProps(api)} placeholder="fk_tabla_columna" spellCheck={false} className={`${inputCls} font-mono text-[12px]`} />
      </Section>

      <div className="border-t border-[var(--win-line)] px-4 py-3.5">
        <button
          type="button"
          onClick={() => {
            set((s) => ({ ...s, relations: s.relations.filter((x) => x.id !== r.id) }));
            api.onSelect(null);
          }}
          className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-[#e5484d]/10 text-[12px] font-medium text-[#e5484d] transition hover:bg-[#e5484d]/15 active:scale-95"
        >
          <Icon name="trash" className="size-3.5" />
          Eliminar relación
        </button>
      </div>
    </>
  );
}

function TableChip({ t, cols, onClick, label }: { t?: Table; cols: string; onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} className="min-w-0 flex-1 rounded-xl border border-[var(--win-line)] px-2.5 py-2 text-left transition hover:border-accent/50">
      <span className="flex items-center gap-1.5">
        <span className="size-2 shrink-0 rounded-full" style={{ background: t?.color }} />
        <span className="truncate text-[12.5px] font-semibold">{t?.name ?? "?"}</span>
      </span>
      <span className="mt-0.5 block truncate font-mono text-[11px] text-ctp-overlay1">{cols}</span>
      <span className="text-[10px] text-ctp-overlay0">{label}</span>
    </button>
  );
}

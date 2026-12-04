/**
 * Modelo del diagrama entidad-relación. Las relaciones apuntan a ids
 * (no a nombres), así renombrar tablas o columnas no rompe nada.
 */

export type Column = {
  id: string;
  name: string;
  type: string;
  pk: boolean;
  notNull: boolean;
  unique: boolean;
  autoIncrement: boolean;
  default?: string;
  /** Expresión de un CHECK que solo usa esta columna, p. ej. `estrellas BETWEEN 1 AND 5`. */
  check?: string;
  comment?: string;
};

export type Table = {
  id: string;
  name: string;
  schema?: string;
  columns: Column[];
  x: number;
  y: number;
  color: string;
  comment?: string;
};

export const FK_ACTIONS = ["NO ACTION", "CASCADE", "SET NULL", "RESTRICT", "SET DEFAULT"] as const;
export type FkAction = (typeof FK_ACTIONS)[number];

/** `from` = tabla hija (la que tiene la llave foránea); `to` = tabla referenciada. */
export type Relation = {
  id: string;
  name?: string;
  fromTable: string;
  fromColumns: string[];
  toTable: string;
  toColumns: string[];
  onDelete?: FkAction;
  onUpdate?: FkAction;
};

export type Schema = { tables: Table[]; relations: Relation[] };

export type Dialect = "postgres" | "mysql" | "sqlite" | "sqlserver";
export const DIALECTS: { id: Dialect; label: string }[] = [
  { id: "postgres", label: "PostgreSQL" },
  { id: "mysql", label: "MySQL" },
  { id: "sqlite", label: "SQLite" },
  { id: "sqlserver", label: "SQL Server" },
];

export const TABLE_COLORS = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#ec4899", "#8b5cf6", "#14b8a6", "#f97316", "#64748b"];

export const EMPTY: Schema = { tables: [], relations: [] };

let counter = 0;
export const uid = (prefix: string) => `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function newColumn(patch: Partial<Column> = {}): Column {
  return { id: uid("c"), name: "columna", type: "varchar(255)", pk: false, notNull: false, unique: false, autoIncrement: false, ...patch };
}

export const defaultPkType = (d: Dialect) => (d === "sqlite" ? "INTEGER" : d === "mysql" ? "INT" : d === "sqlserver" ? "INT" : "integer");

export function newTable(name: string, x: number, y: number, color: string, dialect: Dialect): Table {
  return {
    id: uid("t"),
    name,
    x,
    y,
    color,
    columns: [
      newColumn({ name: "id", type: defaultPkType(dialect), pk: true, notNull: true, autoIncrement: true }),
      newColumn({ name: "created_at", type: dialect === "sqlserver" ? "DATETIME2" : dialect === "mysql" ? "DATETIME" : dialect === "sqlite" ? "TEXT" : "timestamptz", notNull: true }),
    ],
  };
}

/** Nombre libre del estilo `tabla_2`. */
export function freeName(base: string, taken: string[]) {
  const set = new Set(taken.map((t) => t.toLowerCase()));
  if (!set.has(base.toLowerCase())) return base;
  for (let i = 2; ; i++) if (!set.has(`${base}_${i}`.toLowerCase())) return `${base}_${i}`;
}

// ── Consultas ────────────────────────────────────────────────────────────
export const tableById = (s: Schema, id: string) => s.tables.find((t) => t.id === id);
export const colById = (t: Table | undefined, id: string) => t?.columns.find((c) => c.id === id);

export function fkColumnIds(s: Schema, tableId: string) {
  const ids = new Set<string>();
  for (const r of s.relations) if (r.fromTable === tableId) r.fromColumns.forEach((c) => ids.add(c));
  return ids;
}

/** Cardinalidad derivada: 1:1 si la FK es única (o es toda la PK); opcional si alguna columna admite NULL. */
export function cardinality(s: Schema, r: Relation) {
  const t = tableById(s, r.fromTable);
  const cols = r.fromColumns.map((id) => colById(t, id)).filter((c): c is Column => !!c);
  const pkIds = t?.columns.filter((c) => c.pk).map((c) => c.id) ?? [];
  const isWholePk = pkIds.length > 0 && pkIds.length === r.fromColumns.length && r.fromColumns.every((id) => pkIds.includes(id));
  const one = (cols.length === 1 && (cols[0].unique || (cols[0].pk && pkIds.length === 1))) || isWholePk;
  const optional = cols.some((c) => !c.notNull && !c.pk);
  return { one, optional, label: one ? "1:1" : "N:1" };
}

export function relationLabel(s: Schema, r: Relation) {
  const ft = tableById(s, r.fromTable);
  const tt = tableById(s, r.toTable);
  const fc = r.fromColumns.map((id) => colById(ft, id)?.name ?? "?").join(", ");
  const tc = r.toColumns.map((id) => colById(tt, id)?.name ?? "?").join(", ");
  return { from: `${ft?.name ?? "?"}.${fc}`, to: `${tt?.name ?? "?"}.${tc}`, fromTable: ft?.name ?? "?", toTable: tt?.name ?? "?", fc, tc };
}

// ── Sugerencias por convención de nombres ────────────────────────────────
export type Suggestion = { key: string; fromTable: string; fromColumn: string; toTable: string; toColumn: string };

const norm = (s: string) => s.toLowerCase().replace(/^(tbl_|tb_|t_)/, "");
function candidates(base: string) {
  const b = base.toLowerCase();
  const out = new Set([b, `${b}s`, `${b}es`]);
  if (b.endsWith("y")) out.add(`${b.slice(0, -1)}ies`);
  if (b.endsWith("s")) out.add(b.slice(0, -1));
  return out;
}

/** Columnas tipo `cliente_id`, `clienteId` o `id_cliente` que apuntan a una tabla existente y aún no son FK. */
export function suggestRelations(s: Schema): Suggestion[] {
  const out: Suggestion[] = [];
  const byName = new Map<string, Table>();
  for (const t of s.tables) byName.set(norm(t.name), t);
  for (const t of s.tables) {
    const fks = fkColumnIds(s, t.id);
    for (const c of t.columns) {
      if (fks.has(c.id) || (c.pk && t.columns.filter((x) => x.pk).length === 1)) continue;
      const m = c.name.match(/^(.+?)_?id$/i) ?? c.name.match(/^id_?(.+)$/i) ?? c.name.match(/^(.+?)_?(?:fk|key)$/i);
      if (!m || !m[1]) continue;
      const base = m[1].replace(/_$/, "");
      let target: Table | undefined;
      for (const cand of candidates(base)) if ((target = byName.get(cand))) break;
      if (!target) continue;
      const pks = target.columns.filter((x) => x.pk);
      const to = pks.length === 1 ? pks[0] : target.columns.find((x) => x.name.toLowerCase() === "id");
      if (!to || (target.id === t.id && to.id === c.id)) continue;
      out.push({ key: `${t.id}:${c.id}`, fromTable: t.id, fromColumn: c.id, toTable: target.id, toColumn: to.id });
    }
  }
  return out;
}

// ── Operaciones (inmutables) ─────────────────────────────────────────────
export function updateTable(s: Schema, id: string, fn: (t: Table) => Table): Schema {
  return { ...s, tables: s.tables.map((t) => (t.id === id ? fn(t) : t)) };
}

export function updateColumn(s: Schema, tableId: string, colId: string, patch: Partial<Column>): Schema {
  return updateTable(s, tableId, (t) => ({ ...t, columns: t.columns.map((c) => (c.id === colId ? { ...c, ...patch, ...(patch.pk ? { notNull: true } : {}) } : c)) }));
}

export function removeColumn(s: Schema, tableId: string, colId: string): Schema {
  const next = updateTable(s, tableId, (t) => ({ ...t, columns: t.columns.filter((c) => c.id !== colId) }));
  return { ...next, relations: next.relations.filter((r) => !(r.fromTable === tableId && r.fromColumns.includes(colId)) && !(r.toTable === tableId && r.toColumns.includes(colId))) };
}

export function removeTable(s: Schema, id: string): Schema {
  return { tables: s.tables.filter((t) => t.id !== id), relations: s.relations.filter((r) => r.fromTable !== id && r.toTable !== id) };
}

export function addRelation(s: Schema, fromTable: string, fromColumn: string, toTable: string, toColumn: string): { schema: Schema; id: string | null } {
  if (fromTable === toTable && fromColumn === toColumn) return { schema: s, id: null };
  const dup = s.relations.find((r) => r.fromTable === fromTable && r.fromColumns.length === 1 && r.fromColumns[0] === fromColumn);
  if (dup) return { schema: s, id: null };
  const ft = tableById(s, fromTable);
  const tt = tableById(s, toTable);
  const id = uid("r");
  const name = `fk_${ft?.name ?? "t"}_${colById(ft, fromColumn)?.name ?? "c"}`.toLowerCase();
  const target = colById(tt, toColumn);
  let next: Schema = { ...s, relations: [...s.relations, { id, name, fromTable, fromColumns: [fromColumn], toTable, toColumns: [toColumn] }] };
  // Si la columna hija no tiene tipo útil, hereda el de la referenciada
  const fc = colById(ft, fromColumn);
  if (fc && target && (!fc.type || fc.type === "varchar(255)")) next = updateColumn(next, fromTable, fromColumn, { type: target.type.replace(/^(big|small)?serial$/i, (m) => (m.toLowerCase().startsWith("big") ? "bigint" : "integer")) });
  return { schema: next, id };
}

/** Crea en `child` una columna `<padre>_id` y la relación hacia la PK del padre. */
export function addFkColumn(s: Schema, childId: string, parentId: string): { schema: Schema; id: string | null } {
  const child = tableById(s, childId);
  const parent = tableById(s, parentId);
  const pk = parent?.columns.find((c) => c.pk);
  if (!child || !parent || !pk) return { schema: s, id: null };
  const singular = parent.name.replace(/(es|s)$/i, "") || parent.name;
  const name = freeName(`${singular}_id`.toLowerCase(), child.columns.map((c) => c.name));
  const col = newColumn({ name, type: pk.type.replace(/^(big)?serial$/i, (m) => (m.toLowerCase().startsWith("big") ? "bigint" : "integer")), notNull: true });
  const next = updateTable(s, childId, (t) => ({ ...t, columns: [...t.columns, col] }));
  return addRelation(next, childId, col.id, parentId, pk.id);
}

export function duplicateTable(s: Schema, id: string): { schema: Schema; id: string | null } {
  const t = tableById(s, id);
  if (!t) return { schema: s, id: null };
  const copy: Table = { ...t, id: uid("t"), name: freeName(`${t.name}_copia`, s.tables.map((x) => x.name)), x: t.x + 40, y: t.y + 40, columns: t.columns.map((c) => ({ ...c, id: uid("c") })) };
  return { schema: { ...s, tables: [...s.tables, copy] }, id: copy.id };
}

/** Bounding box en coordenadas del mundo. */
export function bounds(s: Schema, size: (t: Table) => { w: number; h: number }) {
  if (!s.tables.length) return null;
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const t of s.tables) {
    const { w, h } = size(t);
    x0 = Math.min(x0, t.x);
    y0 = Math.min(y0, t.y);
    x1 = Math.max(x1, t.x + w);
    y1 = Math.max(y1, t.y + h);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

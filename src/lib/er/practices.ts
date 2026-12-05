import { kindOf } from "./fake-data";
import { suggestRelations, type Dialect, type Schema } from "./model";

/**
 * Revisión automática de un modelo contra buenas prácticas de diseño.
 * Solo usa el esquema (sin IA) y devuelve hallazgos ligados a la práctica
 * que los explica en Learning.
 */

export type PracticeId = "nombres" | "llaves" | "tipos" | "foraneas" | "obligatorios" | "reglas" | "atomico" | "derivados" | "indices" | "auditoria" | "catalogos" | "seguridad";

export type Finding = { practice: PracticeId; level: "error" | "warn" | "info"; text: string; where: string[] };

const RESERVED = new Set(["user", "order", "group", "table", "select", "from", "where", "desc", "asc", "key", "index", "check", "column", "default", "references", "primary", "foreign", "limit", "offset", "join", "union", "values", "grant", "role", "session", "level", "comment", "range", "rank", "row", "rows", "position", "value", "date", "time", "timestamp", "year", "month", "day", "hour"]);
const RESERVED_TABLE = new Set(["user", "order", "group", "table", "select", "from", "where", "key", "index", "check", "column", "default", "references", "join", "union", "values", "grant", "session", "range", "rank", "row", "rows", "position", "value", "comment"]);
const MONEY = /(precio|price|total|monto|amount|valor|costo|cost|saldo|balance|subtotal|importe|salario|salary|sueldo|tarifa|fee|descuento|impuesto|tax)/i;
const DATE_N = /(fecha|date|_at$|_en$|nacimiento|vence|vencimiento)/i;
const CREATED = /^(created_?at|creado_en|creado|fecha_creacion|created|created_on|fecha_registro|registrado_en|inserted_at|fecha_alta|date_created)$/i;
const STATUS = /^(estado|status|state|tipo|type|prioridad|priority|nivel|etapa|stage|fase)$|(_estado|_status|_tipo|_type)$/i;
const PASS = /(password|contrasena|contraseña|clave|passwd)$/i;
const LIST = /^(tags|etiquetas|telefonos|phones|emails|correos|ids|items|categorias|productos|roles|permisos)$/i;

const style = (n: string) => (/^[a-z][a-z0-9]*(_[a-z0-9]+)*$/.test(n) ? "snake" : /^[A-Z][A-Za-z0-9]*$/.test(n) ? "pascal" : /^[a-z][A-Za-z0-9]*$/.test(n) ? "camel" : "otro");

export function audit(s: Schema, dialect: Dialect): Finding[] {
  const out: Finding[] = [];
  if (!s.tables.length) return out;
  const add = (practice: PracticeId, level: Finding["level"], text: string, where: string[]) => where.length && out.push({ practice, level, text, where: [...new Set(where)] });

  // Llaves primarias
  add("llaves", "error", "Tablas sin llave primaria: no hay forma segura de identificar, editar ni relacionar una fila.", s.tables.filter((t) => !t.columns.some((c) => c.pk)).map((t) => t.name));

  // Nombres
  const styles = new Map<string, string[]>();
  for (const t of s.tables) {
    const st = style(t.name);
    styles.set(st, [...(styles.get(st) ?? []), t.name]);
  }
  if (styles.size > 1) {
    const main = [...styles].sort((a, b) => b[1].length - a[1].length)[0][0];
    add("nombres", "warn", "Las tablas mezclan estilos de nombre (snake_case, camelCase, PascalCase…). Elige uno y úsalo siempre.", [...styles].filter(([k]) => k !== main).flatMap(([, v]) => v));
  }
  const odd: string[] = [];
  for (const t of s.tables) {
    if (/[\sáéíóúñÁÉÍÓÚÑ-]/.test(t.name)) odd.push(t.name);
    for (const c of t.columns) if (/[\sáéíóúñÁÉÍÓÚÑ-]/.test(c.name)) odd.push(`${t.name}.${c.name}`);
  }
  add("nombres", "warn", "Nombres con espacios, tildes, ñ o guiones: obligan a usar comillas y fallan entre motores.", odd);
  add("nombres", "warn", "Nombres que son palabras reservadas de SQL: hay que citarlos siempre y confunden.", [
    ...s.tables.filter((t) => RESERVED_TABLE.has(t.name.toLowerCase())).map((t) => t.name),
    ...s.tables.flatMap((t) => t.columns.filter((c) => RESERVED.has(c.name.toLowerCase())).map((c) => `${t.name}.${c.name}`)),
  ]);

  // Tipos
  const money: string[] = [];
  const textDates: string[] = [];
  for (const t of s.tables)
    for (const c of t.columns) {
      const ty = c.type.toLowerCase();
      if (MONEY.test(c.name) && /^(float|double|real|float4|float8)\b/.test(ty)) money.push(`${t.name}.${c.name} (${c.type})`);
      if (dialect !== "sqlite" && DATE_N.test(c.name) && kindOf(c).k === "text") textDates.push(`${t.name}.${c.name} (${c.type})`);
    }
  add("tipos", "error", "Dinero guardado como FLOAT/REAL: pierde centavos por redondeo. Usa DECIMAL(12,2) o NUMERIC.", money);
  add("tipos", "warn", "Fechas guardadas como texto: no se pueden ordenar, comparar ni validar bien. Usa DATE o TIMESTAMP.", textDates);

  // Llaves foráneas
  add(
    "foraneas",
    "warn",
    "Columnas que apuntan a otra tabla sin REFERENCES: la base no impide valores que no existen.",
    suggestRelations(s).map((x) => {
      const t = s.tables.find((y) => y.id === x.fromTable);
      return `${t?.name}.${t?.columns.find((c) => c.id === x.fromColumn)?.name}`;
    }),
  );
  const noAction = s.relations.filter((r) => !r.onDelete);
  if (noAction.length >= 2 && noAction.length === s.relations.length)
    add("foraneas", "info", "Ninguna relación define ON DELETE. Decide para cada una si al borrar el padre se borran los hijos (CASCADE), quedan vacíos (SET NULL) o se impide (RESTRICT).", noAction.map((r) => s.tables.find((t) => t.id === r.fromTable)?.name ?? "?"));
  if (s.tables.length > 2) {
    const linked = new Set(s.relations.flatMap((r) => [r.fromTable, r.toTable]));
    add("foraneas", "info", "Tablas sin ninguna relación: revisa si les falta una llave foránea.", s.tables.filter((t) => !linked.has(t.id)).map((t) => t.name));
  }

  // Un dato por columna
  const groups: string[] = [];
  const lists: string[] = [];
  for (const t of s.tables) {
    const bases = new Map<string, number>();
    for (const c of t.columns) {
      const m = /^(.*?)_?(\d)$/.exec(c.name);
      if (m && m[1]) bases.set(m[1], (bases.get(m[1]) ?? 0) + 1);
      if (LIST.test(c.name) && kindOf(c).k === "text") lists.push(`${t.name}.${c.name}`);
    }
    for (const [b, n] of bases) if (n >= 2) groups.push(`${t.name}.${b}1, ${b}2…`);
  }
  add("atomico", "warn", "Grupos repetidos (telefono1, telefono2…): rompen la 1FN. Pásalos a una tabla hija.", groups);
  add("atomico", "warn", "Columnas que parecen guardar listas en texto: usa una tabla relacionada (1:N o N:M).", lists);

  // Obligatorios
  const loose = s.tables.filter((t) => t.columns.length > 2 && t.columns.filter((c) => !c.pk).every((c) => !c.notNull)).map((t) => t.name);
  add("obligatorios", "info", "Tablas donde ninguna columna es NOT NULL: se pueden guardar filas vacías.", loose);

  // Reglas
  add("reglas", "info", "Emails sin UNIQUE: dos cuentas podrían quedar con el mismo correo.", s.tables.flatMap((t) => t.columns.filter((c) => /e?mail|correo/i.test(c.name) && !c.unique && !c.pk).map((c) => `${t.name}.${c.name}`)));
  add("catalogos", "info", "Estados o tipos como texto libre: limita los valores con CHECK, ENUM o una tabla catálogo.", s.tables.flatMap((t) => t.columns.filter((c) => STATUS.test(c.name) && kindOf(c).k === "text" && !c.check && !s.relations.some((r) => r.fromColumns.includes(c.id))).map((c) => `${t.name}.${c.name}`)));

  // Seguridad
  add("seguridad", "error", "Columnas que parecen guardar contraseñas en texto: guarda solo un hash (bcrypt/argon2) en password_hash.", s.tables.flatMap((t) => t.columns.filter((c) => PASS.test(c.name) && !/hash/i.test(c.name)).map((c) => `${t.name}.${c.name}`)));

  // Auditoría
  const noDates = s.tables.filter((t) => !t.columns.some((c) => CREATED.test(c.name)));
  if (noDates.length && noDates.length >= Math.ceil(s.tables.length / 2)) add("auditoria", "info", "Tablas sin fecha de creación: útil para auditar, ordenar y depurar.", noDates.map((t) => t.name));

  const order = { error: 0, warn: 1, info: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}

/** Puntaje 0-100 para mostrar el estado general. */
export function score(f: Finding[]) {
  const pen = f.reduce((n, x) => n + (x.level === "error" ? 18 : x.level === "warn" ? 9 : 4), 0);
  return Math.max(0, 100 - pen);
}

import { TABLE_COLORS, uid, type Column, type FkAction, type Relation, type Schema, type Table } from "./model";

/**
 * Parser tolerante de DDL: entiende CREATE TABLE, ALTER TABLE … ADD
 * (FOREIGN KEY, PRIMARY KEY, UNIQUE, COLUMN), COMMENT ON y CREATE UNIQUE INDEX
 * en los dialectos más comunes (PostgreSQL/pg_dump, MySQL/mysqldump, SQLite,
 * SQL Server). Lo que no entiende lo ignora y lo reporta como aviso.
 */

type Tok = { k: "w" | "q" | "s" | "n" | "p"; v: string; line: number };
export type ParseWarning = { line: number; message: string };
export type ParseResult = { schema: Schema; warnings: ParseWarning[]; statements: number };

// ── Tokenizador ──────────────────────────────────────────────────────────
function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  const n = src.length;
  let i = 0;
  let line = 1;
  const countLines = (a: number, b: number) => {
    for (let j = a; j < b; j++) if (src[j] === "\n") line++;
  };
  while (i < n) {
    const c = src[i];
    if (c === "\n") {
      line++;
      i++;
      continue;
    }
    if (c === " " || c === "\t" || c === "\r" || c === "\f") {
      i++;
      continue;
    }
    if ((c === "-" && src[i + 1] === "-") || c === "#") {
      while (i < n && src[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      const stop = end < 0 ? n : end + 2;
      countLines(i, stop);
      i = stop;
      continue;
    }
    const start = line;
    if (c === "'" || ((c === "N" || c === "E" || c === "e") && src[i + 1] === "'")) {
      let j = c === "'" ? i + 1 : i + 2;
      while (j < n) {
        if (src[j] === "\\" && src[j + 1]) j += 2;
        else if (src[j] === "'" && src[j + 1] === "'") j += 2;
        else if (src[j] === "'") break;
        else j++;
      }
      countLines(i, j);
      out.push({ k: "s", v: src.slice(i, j + 1), line: start });
      i = j + 1;
      continue;
    }
    if (c === '"' || c === "`") {
      let j = i + 1;
      let v = "";
      while (j < n) {
        if (src[j] === c && src[j + 1] === c) {
          v += c;
          j += 2;
        } else if (src[j] === c) break;
        else v += src[j++];
      }
      countLines(i, j);
      out.push({ k: "q", v, line: start });
      i = j + 1;
      continue;
    }
    if (c === "[") {
      // [Identificador] de SQL Server; `text[]` o `int[3]` de Postgres son puntuación
      if (src[i + 1] !== "]" && !/[0-9]/.test(src[i + 1] ?? "")) {
        const end = src.indexOf("]", i + 1);
        if (end > 0) {
          out.push({ k: "q", v: src.slice(i + 1, end), line });
          i = end + 1;
          continue;
        }
      }
    }
    if (c === "$") {
      const m = /^\$[A-Za-z_]*\$/.exec(src.slice(i, i + 64));
      if (m) {
        const end = src.indexOf(m[0], i + m[0].length);
        const stop = end < 0 ? n : end + m[0].length;
        countLines(i, stop);
        out.push({ k: "s", v: src.slice(i, stop), line: start });
        i = stop;
        continue;
      }
    }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      const m = /^[0-9]*\.?[0-9]+(?:[eE][+-]?[0-9]+)?/.exec(src.slice(i, i + 64));
      const v = m ? m[0] : c;
      out.push({ k: "n", v, line });
      i += v.length;
      continue;
    }
    if (/[A-Za-z_À-￿@]/.test(c)) {
      let j = i + 1;
      while (j < n && /[\w$À-￿@#]/.test(src[j])) j++;
      out.push({ k: "w", v: src.slice(i, j), line });
      i = j;
      continue;
    }
    if (c === ":" && src[i + 1] === ":") {
      out.push({ k: "p", v: "::", line });
      i += 2;
      continue;
    }
    out.push({ k: "p", v: c, line });
    i++;
  }
  return out;
}

function splitStatements(toks: Tok[]): Tok[][] {
  const out: Tok[][] = [];
  let cur: Tok[] = [];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    const isGo = t.k === "w" && t.v.toUpperCase() === "GO" && (i === 0 || toks[i - 1].line < t.line);
    if ((t.k === "p" && t.v === ";") || isGo) {
      if (cur.length) out.push(cur);
      cur = [];
    } else cur.push(t);
  }
  if (cur.length) out.push(cur);
  return out;
}

// ── Cursor ───────────────────────────────────────────────────────────────
class Cur {
  i = 0;
  constructor(public t: Tok[]) {}
  peek(o = 0) {
    return this.t[this.i + o];
  }
  done() {
    return this.i >= this.t.length;
  }
  next() {
    return this.t[this.i++];
  }
  is(word: string, o = 0) {
    const t = this.t[this.i + o];
    return !!t && t.k === "w" && t.v.toUpperCase() === word;
  }
  isP(ch: string, o = 0) {
    const t = this.t[this.i + o];
    return !!t && t.k === "p" && t.v === ch;
  }
  /** Consume la primera alternativa que coincida ("A", "B C" = secuencia). */
  opt(...alts: string[]) {
    return alts.some((a) => this.eat(...a.split(" ")));
  }
  /** Consume la secuencia de palabras si coincide completa. */
  eat(...words: string[]) {
    for (let j = 0; j < words.length; j++) if (!this.is(words[j], j)) return false;
    this.i += words.length;
    return true;
  }
  line() {
    return (this.peek() ?? this.t[this.t.length - 1])?.line ?? 0;
  }
  /** Estando en "(", devuelve los elementos separados por comas de primer nivel. */
  group(): Tok[][] {
    if (!this.isP("(")) return [];
    this.i++;
    const items: Tok[][] = [];
    let cur: Tok[] = [];
    let depth = 0;
    while (!this.done()) {
      const t = this.next();
      if (t.k === "p" && t.v === "(") depth++;
      if (t.k === "p" && t.v === ")") {
        if (depth === 0) break;
        depth--;
      }
      if (t.k === "p" && t.v === "," && depth === 0) {
        items.push(cur);
        cur = [];
      } else cur.push(t);
    }
    if (cur.length) items.push(cur);
    return items;
  }
  /** Salta un grupo entre paréntesis completo (si lo hay). */
  skipGroup() {
    if (this.isP("(")) this.group();
  }
}

const isIdent = (t?: Tok) => !!t && (t.k === "w" || t.k === "q");

type QName = { schema?: string; name: string };
function readName(c: Cur): QName | null {
  if (!isIdent(c.peek())) return null;
  const parts = [c.next().v];
  while (c.isP(".") && isIdent(c.peek(1))) {
    c.i++;
    parts.push(c.next().v);
  }
  return parts.length > 1 ? { schema: parts[parts.length - 2], name: parts[parts.length - 1] } : { name: parts[0] };
}

/** Reconstruye texto legible a partir de tokens (para tipos y defaults). */
function join(toks: Tok[]) {
  let s = "";
  let prev: Tok | undefined;
  for (const t of toks) {
    const v = t.k === "q" ? (/^[A-Za-z_][\w]*$/.test(t.v) ? t.v : `"${t.v}"`) : t.v;
    const noSpaceBefore = t.k === "p" && ["(", ")", ",", ".", "::", "[", "]"].includes(t.v);
    // Operadores de dos caracteres (>=, <=, <>, !=) llegan como dos tokens
    const opPair = prev && prev.k === "p" && t.k === "p" && "<>!".includes(prev.v) && "=>".includes(t.v);
    const noSpaceAfterPrev = opPair || (prev && prev.k === "p" && ["(", ".", "::", "["].includes(prev.v));
    if (s && !noSpaceBefore && !noSpaceAfterPrev) s += " ";
    s += v;
    if (t.k === "p" && t.v === ",") s += " ";
    prev = t;
  }
  return s.replace(/ ,/g, ",").replace(/,\s+\)/g, ")").replace(/\s+/g, " ").trim();
}

/** Texto de un grupo entre paréntesis: `(a > 0 AND b IN ('x', 'y'))` → `a > 0 AND b IN('x', 'y')`. */
const groupText = (c: Cur) =>
  c
    .group()
    .map(join)
    .join(", ")
    .replace(/\b(IN|AND|OR|NOT)\(/gi, "$1 (");

/** Une dos condiciones CHECK sobre la misma columna. */
const andCheck = (a: string | undefined, b: string) => (a ? `(${a}) AND (${b})` : b);

const unquote = (s: string) => {
  const m = /^[NEe]?'([\s\S]*)'$/.exec(s);
  return m ? m[1].replace(/''/g, "'") : s;
};

/** Nombres de una lista de columnas: `(a, b DESC, name(10))` → [a, b, name]. */
function colNames(items: Tok[][]) {
  return items.map((it) => it.find(isIdent)?.v).filter((v): v is string => !!v);
}

// Palabras que terminan el tipo de una columna o una expresión DEFAULT
const STOP = new Set([
  "NOT", "NULL", "PRIMARY", "UNIQUE", "DEFAULT", "REFERENCES", "CHECK", "CONSTRAINT", "AUTO_INCREMENT", "AUTOINCREMENT",
  "IDENTITY", "GENERATED", "COMMENT", "COLLATE", "ON", "CHARSET", "AS", "ENCODE", "STORAGE", "COMPRESSION", "VISIBLE",
  "INVISIBLE", "SPARSE", "ROWGUIDCOL", "FILESTREAM", "MASKED", "KEY", "FOREIGN",
]);
const isStop = (c: Cur) => {
  const t = c.peek();
  if (!t || t.k !== "w") return false;
  const u = t.v.toUpperCase();
  if (u === "CHARACTER") return c.is("SET", 1);
  return STOP.has(u);
};

/** Tokens hasta la próxima palabra de parada de primer nivel (agrupa paréntesis). */
function until(c: Cur, stop: (c: Cur) => boolean) {
  const out: Tok[] = [];
  let depth = 0;
  while (!c.done()) {
    if (depth === 0 && stop(c)) break;
    const t = c.next();
    if (t.k === "p" && t.v === "(") depth++;
    if (t.k === "p" && t.v === ")") depth--;
    out.push(t);
  }
  return out;
}

function readAction(c: Cur): FkAction | undefined {
  if (c.eat("CASCADE")) return "CASCADE";
  if (c.eat("RESTRICT")) return "RESTRICT";
  if (c.eat("NO", "ACTION")) return "NO ACTION";
  if (c.eat("SET", "NULL")) return "SET NULL";
  if (c.eat("SET", "DEFAULT")) return "SET DEFAULT";
  return undefined;
}

type PendingFk = { table: string; cols: string[]; ref: QName; refCols: string[] | null; onDelete?: FkAction; onUpdate?: FkAction; name?: string; line: number };

function readReferences(c: Cur, table: string, cols: string[], name: string | undefined, line: number): PendingFk | null {
  if (!c.eat("REFERENCES")) return null;
  const ref = readName(c);
  if (!ref) return null;
  const refCols = c.isP("(") ? colNames(c.group()) : null;
  const fk: PendingFk = { table, cols, ref, refCols, name, line };
  for (;;) {
    if (c.eat("ON", "DELETE")) fk.onDelete = readAction(c);
    else if (c.eat("ON", "UPDATE")) fk.onUpdate = readAction(c);
    else if (c.eat("MATCH")) c.next();
    else if (c.eat("NOT", "DEFERRABLE") || c.eat("DEFERRABLE") || c.eat("INITIALLY", "DEFERRED") || c.eat("INITIALLY", "IMMEDIATE") || c.eat("NOT", "FOR", "REPLICATION")) continue;
    else break;
  }
  return fk;
}

// ── Parser ───────────────────────────────────────────────────────────────
export function parseSql(src: string): ParseResult {
  const warnings: ParseWarning[] = [];
  const tables = new Map<string, Table>();
  const order: Table[] = [];
  const fks: PendingFk[] = [];
  const key = (q: QName) => q.name.toLowerCase();
  const findTable = (q: QName) => tables.get(key(q));
  const findCol = (t: Table, name: string) => t.columns.find((c) => c.name.toLowerCase() === name.toLowerCase());

  const stmts = splitStatements(tokenize(src));

  const columnDef = (c: Cur, t: Table) => {
    const nameTok = c.next();
    const col: Column = { id: uid("c"), name: nameTok.v, type: "", pk: false, notNull: false, unique: false, autoIncrement: false };
    col.type = join(until(c, isStop));
    if (/^(small|big)?serial[248]?$/i.test(col.type)) col.autoIncrement = true;
    const line = nameTok.line;
    while (!c.done()) {
      if (c.eat("NOT", "NULL")) col.notNull = true;
      else if (c.eat("NULL")) col.notNull = false;
      else if (c.eat("PRIMARY", "KEY")) {
        col.pk = true;
        col.notNull = true;
        c.opt("ASC", "DESC");
        c.opt("CLUSTERED", "NONCLUSTERED");
        if (c.eat("AUTOINCREMENT")) col.autoIncrement = true;
      } else if (c.eat("UNIQUE")) {
        col.unique = true;
        c.eat("KEY");
        c.opt("CLUSTERED", "NONCLUSTERED");
      } else if (c.eat("DEFAULT")) {
        const d = join(until(c, isStop));
        col.default = d;
        if (/^nextval\(/i.test(d)) col.autoIncrement = true;
      } else if (c.is("REFERENCES")) {
        const fk = readReferences(c, t.name, [col.name], undefined, line);
        if (fk) fks.push(fk);
      } else if (c.eat("CHECK")) {
        const chk = groupText(c);
        if (chk) col.check = andCheck(col.check, chk);
      } else if (c.eat("CONSTRAINT")) c.next();
      else if (c.eat("AUTO_INCREMENT") || c.eat("AUTOINCREMENT")) col.autoIncrement = true;
      else if (c.eat("IDENTITY")) {
        col.autoIncrement = true;
        c.skipGroup();
      } else if (c.eat("GENERATED")) {
        c.opt("ALWAYS", "BY DEFAULT");
        c.eat("ON", "NULL");
        if (c.eat("AS", "IDENTITY")) {
          col.autoIncrement = true;
          c.skipGroup();
        } else if (c.eat("AS")) {
          c.skipGroup();
          c.opt("STORED", "VIRTUAL");
        }
      } else if (c.eat("AS")) {
        c.skipGroup();
        c.opt("PERSISTED", "STORED", "VIRTUAL");
      } else if (c.eat("COMMENT")) {
        const s = c.next();
        if (s?.k === "s") col.comment = unquote(s.v);
      } else if (c.eat("COLLATE") || c.eat("CHARSET") || c.eat("CHARACTER", "SET") || c.eat("ENCODE") || c.eat("STORAGE") || c.eat("COMPRESSION")) c.next();
      else if (c.eat("ON", "UPDATE")) until(c, isStop);
      else c.next();
    }
    return col;
  };

  /** Restricción de tabla (dentro de CREATE TABLE o en ALTER TABLE ADD). Devuelve false si no lo es. */
  const tableConstraint = (c: Cur, t: Table): boolean => {
    const start = c.i;
    let name: string | undefined;
    if (c.eat("CONSTRAINT")) name = c.next()?.v;
    const line = c.line();
    if (c.eat("PRIMARY", "KEY")) {
      c.opt("CLUSTERED", "NONCLUSTERED");
      for (const n of colNames(c.group())) {
        const col = findCol(t, n);
        if (col) {
          col.pk = true;
          col.notNull = true;
        } else warnings.push({ line, message: `PRIMARY KEY de "${t.name}" menciona "${n}", que no existe` });
      }
      return true;
    }
    if (c.eat("FOREIGN", "KEY")) {
      if (isIdent(c.peek()) && !c.isP("(")) c.next(); // nombre de índice (MySQL)
      const cols = colNames(c.group());
      const fk = readReferences(c, t.name, cols, name, line);
      if (fk) fks.push(fk);
      return true;
    }
    if (c.eat("UNIQUE")) {
      c.opt("KEY", "INDEX");
      c.opt("CLUSTERED", "NONCLUSTERED");
      if (isIdent(c.peek()) && !c.isP("(")) c.next();
      const cols = colNames(c.group());
      if (cols.length === 1) {
        const col = findCol(t, cols[0]);
        if (col) col.unique = true;
      }
      return true;
    }
    if (c.eat("CHECK")) {
      // Solo se conserva si menciona una sola columna (así se puede mostrar y respetar al simular datos)
      const from = c.i;
      const chk = groupText(c);
      const toks = c.t.slice(from, c.i);
      const used = new Set(toks.filter(isIdent).map((k) => findCol(t, k.v)).filter((x): x is Column => !!x));
      if (chk && used.size === 1) {
        const col = [...used][0];
        col.check = andCheck(col.check, chk);
      }
      return true;
    }
    if (c.eat("EXCLUDE")) return true;
    if (name !== undefined) return true; // CONSTRAINT desconocida
    // MySQL: KEY/INDEX/FULLTEXT/SPATIAL nombre (cols)
    // (una columna llamada `key varchar(10)` no cuenta: tras el paréntesis viene un número, no un nombre)
    if (
      (c.is("KEY") || c.is("INDEX") || c.is("FULLTEXT") || c.is("SPATIAL")) &&
      ((c.isP("(", 1) && isIdent(c.peek(2))) || (isIdent(c.peek(1)) && c.isP("(", 2) && isIdent(c.peek(3))) || c.is("KEY", 1) || c.is("INDEX", 1))
    )
      return true;
    if (c.is("PERIOD") || c.is("LIKE")) return true;
    c.i = start;
    return false;
  };

  for (const st of stmts) {
    const c = new Cur(st);
    const line = c.line();

    // CREATE TABLE
    if (c.is("CREATE")) {
      c.next();
      c.eat("OR", "REPLACE");
      while (c.eat("GLOBAL") || c.eat("LOCAL") || c.eat("TEMPORARY") || c.eat("TEMP") || c.eat("UNLOGGED") || c.eat("VIRTUAL") || c.eat("EXTERNAL"));
      if (c.eat("TABLE")) {
        c.eat("IF", "NOT", "EXISTS");
        const qn = readName(c);
        if (!qn) {
          warnings.push({ line, message: "CREATE TABLE sin nombre de tabla" });
          continue;
        }
        if (!c.isP("(")) {
          warnings.push({ line, message: `"${qn.name}": CREATE TABLE … AS/LIKE no se puede dibujar (no declara columnas)` });
          continue;
        }
        const existing = findTable(qn);
        const t: Table = existing ?? { id: uid("t"), name: qn.name, schema: qn.schema, columns: [], x: NaN, y: NaN, color: TABLE_COLORS[order.length % TABLE_COLORS.length] };
        if (existing) {
          warnings.push({ line, message: `La tabla "${qn.name}" se define dos veces; se usa la última` });
          existing.columns = [];
        } else {
          tables.set(key(qn), t);
          order.push(t);
        }
        for (const item of c.group()) {
          if (!item.length) continue;
          const ic = new Cur(item);
          if (tableConstraint(ic, t)) continue;
          if (!isIdent(ic.peek())) {
            warnings.push({ line: item[0].line, message: `No entendí una definición en "${t.name}"` });
            continue;
          }
          t.columns.push(columnDef(ic, t));
        }
        // Opciones de tabla: COMMENT='…' (MySQL)
        while (!c.done()) {
          if (c.eat("COMMENT")) {
            if (c.isP("=")) c.next();
            const s = c.next();
            if (s?.k === "s") t.comment = unquote(s.v);
          } else c.next();
        }
        if (!t.columns.length) warnings.push({ line, message: `La tabla "${t.name}" no tiene columnas` });
        continue;
      }
      // CREATE UNIQUE INDEX … ON tabla (col)
      if (c.eat("UNIQUE")) {
        c.opt("CLUSTERED", "NONCLUSTERED");
        if (c.eat("INDEX")) {
          c.eat("CONCURRENTLY");
          c.eat("IF", "NOT", "EXISTS");
          if (!c.is("ON")) readName(c);
          if (c.eat("ON")) {
            c.eat("ONLY");
            const qn = readName(c);
            if (c.eat("USING")) c.next();
            const t = qn && findTable(qn);
            const cols = colNames(c.group());
            if (t && cols.length === 1) {
              const col = findCol(t, cols[0]);
              if (col) col.unique = true;
            }
          }
        }
      }
      continue;
    }

    // ALTER TABLE
    if (c.eat("ALTER", "TABLE")) {
      c.eat("IF", "EXISTS");
      c.eat("ONLY");
      const qn = readName(c);
      const t = qn && findTable(qn);
      if (!qn) continue;
      if (!t) {
        if (st.some((x) => x.k === "w" && /^(FOREIGN|PRIMARY)$/i.test(x.v))) warnings.push({ line, message: `ALTER TABLE sobre "${qn.name}", que no está definida` });
        continue;
      }
      // Acciones separadas por comas de primer nivel
      const rest = st.slice(c.i);
      const actions: Tok[][] = [];
      let cur: Tok[] = [];
      let depth = 0;
      for (const x of rest) {
        if (x.k === "p" && x.v === "(") depth++;
        if (x.k === "p" && x.v === ")") depth--;
        if (x.k === "p" && x.v === "," && depth === 0) {
          actions.push(cur);
          cur = [];
        } else cur.push(x);
      }
      if (cur.length) actions.push(cur);
      for (const a of actions) {
        const ac = new Cur(a);
        ac.opt("WITH CHECK", "WITH NOCHECK");
        if (ac.eat("ADD")) {
          if (tableConstraint(ac, t)) continue;
          ac.eat("COLUMN");
          ac.eat("IF", "NOT", "EXISTS");
          if (isIdent(ac.peek())) {
            const col = columnDef(ac, t);
            if (!findCol(t, col.name)) t.columns.push(col);
          }
        } else if (ac.eat("MODIFY", "COLUMN") || ac.eat("MODIFY") || ac.eat("CHANGE", "COLUMN")) {
          // MySQL: MODIFY id int NOT NULL AUTO_INCREMENT
          const col = isIdent(ac.peek()) ? findCol(t, ac.peek().v) : undefined;
          if (!col) continue;
          const def = columnDef(ac, t);
          Object.assign(col, { type: def.type || col.type, notNull: def.notNull || col.pk, autoIncrement: def.autoIncrement || col.autoIncrement, unique: def.unique || col.unique });
          if (def.default !== undefined) col.default = def.default;
          if (def.comment !== undefined) col.comment = def.comment;
        } else if (ac.eat("ALTER", "COLUMN") || ac.eat("ALTER")) {
          const name = ac.next()?.v;
          const col = name ? findCol(t, name) : undefined;
          if (!col) continue;
          if (ac.eat("SET", "DEFAULT")) {
            const d = join(until(ac, () => false));
            col.default = d;
            if (/^nextval\(/i.test(d)) col.autoIncrement = true;
          } else if (ac.eat("SET", "NOT", "NULL")) col.notNull = true;
          else if (ac.eat("ADD", "GENERATED")) col.autoIncrement = true;
        }
      }
      continue;
    }

    // COMMENT ON TABLE|COLUMN … IS '…'
    if (c.eat("COMMENT", "ON")) {
      const kind = c.next()?.v.toUpperCase();
      const parts: string[] = [];
      while (isIdent(c.peek()) && !c.is("IS")) {
        parts.push(c.next().v);
        if (c.isP(".")) c.next();
      }
      if (!c.eat("IS")) continue;
      const s = c.next();
      const text = s?.k === "s" ? unquote(s.v) : undefined;
      if (kind === "TABLE") {
        const t = findTable({ name: parts[parts.length - 1] ?? "" });
        if (t && text) t.comment = text;
      } else if (kind === "COLUMN" && parts.length >= 2) {
        const t = findTable({ name: parts[parts.length - 2] });
        const col = t && findCol(t, parts[parts.length - 1]);
        if (col && text) col.comment = text;
      }
    }
  }

  // Resolver llaves foráneas a ids
  const relations: Relation[] = [];
  for (const fk of fks) {
    const from = findTable({ name: fk.table });
    const to = findTable(fk.ref);
    if (!from) continue;
    if (!to) {
      warnings.push({ line: fk.line, message: `${fk.table}(${fk.cols.join(", ")}) referencia a "${fk.ref.name}", que no está definida` });
      continue;
    }
    const fromCols = fk.cols.map((n) => findCol(from, n));
    const toCols = fk.refCols ? fk.refCols.map((n) => findCol(to, n)) : to.columns.filter((c) => c.pk);
    if (fromCols.some((c) => !c) || toCols.some((c) => !c) || !toCols.length || fromCols.length !== toCols.length) {
      warnings.push({ line: fk.line, message: `No pude unir ${fk.table}(${fk.cols.join(", ")}) con ${fk.ref.name}(${fk.refCols?.join(", ") ?? "PK"})` });
      continue;
    }
    relations.push({
      id: uid("r"),
      name: fk.name,
      fromTable: from.id,
      fromColumns: fromCols.map((c) => c!.id),
      toTable: to.id,
      toColumns: toCols.map((c) => c!.id),
      onDelete: fk.onDelete,
      onUpdate: fk.onUpdate,
    });
  }

  if (!order.length && src.trim()) warnings.push({ line: 1, message: "No encontré sentencias CREATE TABLE" });
  return { schema: { tables: order, relations }, warnings, statements: stmts.length };
}

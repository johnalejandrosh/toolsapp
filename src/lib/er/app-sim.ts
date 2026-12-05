import { generateData, kindOf, readCheck, sqlLiteral, type Cell, type Kind } from "./fake-data";
import { q, tableName } from "./generate";
import { cardinality, type Column, type Dialect, type Relation, type Schema, type Table } from "./model";

/**
 * Simulador de app: convierte cualquier modelo en una aplicación usable.
 *
 * Todo se deduce del esquema con reglas fijas (sin IA): qué columna da
 * nombre a cada registro, qué control usa cada campo, qué tablas son de
 * enlace N:M, qué relaciones se ven como pestañas y cómo se comporta un
 * borrado según ON DELETE. Los datos viven en memoria y respetan las mismas
 * restricciones que la base: NOT NULL, UNIQUE, PK, FK y CHECK sencillos.
 */

export type { Cell };
export type Row = { k: string; v: Record<string, Cell> };
/** tableId → filas */
export type Store = Record<string, Row[]>;

export type FieldKind =
  | "int"
  | "dec"
  | "money"
  | "bool"
  | "date"
  | "datetime"
  | "time"
  | "uuid"
  | "json"
  | "blob"
  | "enum"
  | "text"
  | "longtext"
  | "email"
  | "url"
  | "phone"
  | "password"
  | "color";

export type Field = {
  id: string;
  col: Column;
  label: string;
  kind: FieldKind;
  base: Kind;
  required: boolean;
  /** Lo completa el sistema: llave autoincremental/uuid o fechas de creación/edición. */
  auto: "pk" | "created" | "updated" | null;
  options?: (string | number)[];
  min?: number;
  max?: number;
  maxLen?: number;
  scale?: number;
  fk?: { rel: Relation; target: string; targetCol: string };
};

export type ChildLink = { kind: "many" | "one"; rel: Relation; table: string; fkCol: string; refCol: string; label: string };
export type ManyLink = { id: string; junction: string; self: Relation; other: Relation; target: string; label: string };

export type Entity = {
  id: string;
  table: Table;
  label: string;
  singular: string;
  icon: string;
  color: string;
  fields: Field[];
  byCol: Map<string, Field>;
  pk: Field[];
  /** Columnas que forman el nombre visible; vacío = "Pedido #12". */
  title: string[];
  subtitle?: string;
  status?: string;
  layout: "cards" | "table";
  junction: boolean;
  children: ChildLink[];
  many: ManyLink[];
};

export type AppModel = { schema: Schema; entities: Entity[]; byId: Map<string, Entity> };

// ── Nombres legibles ─────────────────────────────────────────────────────
const ACCENTS: Record<string, string> = {
  descripcion: "descripción", direccion: "dirección", telefono: "teléfono", categoria: "categoría", categorias: "categorías", numero: "número",
  codigo: "código", pais: "país", paises: "países", titulo: "título", devolucion: "devolución", prestamo: "préstamo", prestamos: "préstamos",
  creacion: "creación", actualizacion: "actualización", contrasena: "contraseña", metodo: "método", pagina: "página", ultimo: "último",
  ultima: "última", informacion: "información", calificacion: "calificación", ubicacion: "ubicación", resena: "reseña", resenas: "reseñas",
  articulo: "artículo", articulos: "artículos", genero: "género", generos: "géneros", anio: "año", sesion: "sesión", sesiones: "sesiones",
  publicacion: "publicación", inscripcion: "inscripción", valoracion: "valoración", razon: "razón", comision: "comisión", envio: "envío",
  envios: "envíos", credito: "crédito", debito: "débito", electronico: "electrónico", movil: "móvil", imagenes: "imágenes", nomina: "nómina",
  vehiculo: "vehículo", vehiculos: "vehículos", clinica: "clínica", medico: "médico", medicos: "médicos", cancion: "canción", album: "álbum",
  albumes: "álbumes", dia: "día", dias: "días", habitacion: "habitación", poliza: "póliza", transaccion: "transacción", organizacion: "organización",
  region: "región", minimo: "mínimo", maximo: "máximo", unico: "único", cedula: "cédula", acion: "ación", periodo: "período", interes: "interés",
  credencial: "credencial", tecnico: "técnico", tecnicos: "técnicos", rapido: "rápido", via: "vía", catalogo: "catálogo", leccion: "lección",
  calendario: "calendario", ingles: "inglés", espanol: "español", estadistica: "estadística", logistica: "logística", ultimos: "últimos",
};
const SPECIAL: Record<string, string> = {
  id: "ID", created_at: "Creado", updated_at: "Actualizado", deleted_at: "Eliminado", createdat: "Creado", updatedat: "Actualizado",
  creado_en: "Creado", actualizado_en: "Actualizado", sku: "SKU", isbn: "ISBN", url: "URL", nit: "NIT", rut: "RUT", rfc: "RFC", dni: "DNI",
  iva: "IVA", email: "Email", uuid: "UUID",
};

export function humanize(name: string) {
  const base = name.replace(/^.*\./, "");
  const low = base.toLowerCase();
  if (SPECIAL[low]) return SPECIAL[low];
  const words = base
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase())
    .map((w) => SPECIAL[w] ?? ACCENTS[w] ?? w);
  if (!words.length) return base;
  const s = words.join(" ");
  return s[0].toUpperCase() + s.slice(1);
}

/** cliente_id → Cliente · id_autor → Autor */
export function fkLabel(name: string) {
  const s = name.replace(/^(fk_|id_)/i, "").replace(/(_id|_fk|Id|ID)$/, "");
  return humanize(s || name);
}

function singularWord(w: string) {
  const l = w.toLowerCase();
  if (l.length < 4) return w;
  if (/iones$/.test(l)) return w.slice(0, -5) + "ión";
  if (/ces$/.test(l)) return w.slice(0, -3) + "z";
  if (/[^aeiou]ies$/.test(l)) return w.slice(0, -3) + "y";
  if (/(files|bles|cles|ples|tles|gles|kles)$/.test(l)) return w.slice(0, -1);
  if (/(r|l|n|d|j|z)es$/.test(l)) return w.slice(0, -2);
  if (/[aeiouáéó]s$/.test(l)) return w.slice(0, -1);
  if (/[^s]s$/.test(l)) return w.slice(0, -1);
  return w;
}
export function singular(label: string) {
  const parts = label.split(" ");
  // "Pedido items" → "Pedido item"; "Líneas de pedido" → "Línea de pedido"
  const i = parts.findIndex((p, j) => j > 0 && /^(de|del|por|en|para)$/i.test(p));
  const idx = i > 0 ? i - 1 : parts.length - 1;
  parts[idx] = singularWord(parts[idx]);
  return parts.join(" ");
}

// ── Reglas por nombre ────────────────────────────────────────────────────
const TITLE_EXACT = /^(nombre|name|titulo|title|nombre_completo|full_name|fullname|razon_social|asunto|subject|label|etiqueta|display_name|nombre_comercial|alias|username|user_name|usuario|nickname|apodo)$/;
const FIRST_N = /^(nombre|nombres|first_name|firstname|primer_nombre)$/;
const LAST_N = /^(apellido|apellidos|last_name|lastname|surname|primer_apellido)$/;
const TITLE_HAS = /(nombre|name|titulo|title)/;
const CODE_N = /^(codigo|code|sku|isbn|referencia|reference|ref|numero|number|num|folio|placa|matricula|slug|serial|consecutivo|cedula|documento|nit)$|(_codigo|_code)$|^(numero|codigo)_/;
const STATUS_N = /^(estado|status|state|tipo|type|kind|rol|role|prioridad|priority|nivel|level|genero|gender|metodo|metodo_pago|method|payment_method|categoria|category|plan|etapa|stage|fase|phase|modalidad|canal|channel|moneda|currency|talla|size|sexo|turno)$|(_estado|_status|_tipo|_type)$/;
const MONEY_N = /(precio|price|total|monto|amount|valor|costo|cost|saldo|balance|subtotal|importe|salario|salary|sueldo|tarifa|fee|pago|deuda|presupuesto|budget|ingreso|egreso|descuento|discount|impuesto|tax|iva)/;
const EMAIL_N = /(e?mail|correo)/;
const URL_N = /^(url|web|sitio|sitio_web|website|link|enlace|pagina|homepage)$|_url$|^url_|(foto|imagen|image|avatar|logo|photo|picture|thumbnail)/;
const PHONE_N = /(telefono|phone|celular|movil|mobile|tel$|whatsapp)/;
const PASS_N = /(password|contrasena|contraseña|clave|pass_hash|passwd|secret|token|hash)/;
const LONG_N = /(descripcion|description|contenido|content|body|cuerpo|comentario|comment|nota|notes|bio|mensaje|message|resumen|summary|observacion|detalle|texto|text|direccion_completa|instrucciones|biografia|sinopsis|respuesta)/;
const CREATED_N = /^(created_at|creado_en|creado|fecha_creacion|created|created_on|fecha_registro|registrado_en|createdat|inserted_at|fecha_alta|date_created)$/;
const UPDATED_N = /^(updated_at|actualizado_en|actualizado|fecha_actualizacion|modified_at|updated|updated_on|updatedat|fecha_modificacion|last_modified)$/;
const DATE_N = /(fecha|date|_at$|_en$|^dia$|nacimiento|vence|vencimiento|inicio|fin$|hora)/;
const PERSON_T = /client|usuario|user|emplead|employee|persona|person|autor|author|contact|alumn|estudiante|student|paciente|patient|docente|profesor|teacher|vendedor|socio|miembro|member|customer|conductor|driver|huesped|guest|perfil|profile|staff|tecnic|doctor|medic|lector|reader|propietari|owner|inquilin|agente|agent|asesor/;

const ICONS: [RegExp, string][] = [
  [PERSON_T, "user"],
  [/product|articul|item|inventari|stock|bodega|almacen|warehouse/, "package"],
  [/pedido|orden|order|compra|venta|sale|carrito|cart/, "cart"],
  [/pago|payment|factura|invoice|cobro|transac|cuenta|account|wallet|tarjeta/, "card"],
  [/categor|tag|etiqueta|label|genero|tipo|type/, "tag"],
  [/event|cita|reserva|booking|agenda|calendar|horario|turno|sesion|session|appointment/, "calendar"],
  [/post|articulo|blog|noticia|news|pagina|page|documento|document|archivo|file|nota|note/, "file"],
  [/comentario|comment|mensaje|message|chat|resena|review|opinion|respuesta|reply/, "chat"],
  [/envio|shipment|entrega|delivery|ruta|route|vehicul|transport/, "truck"],
  [/empresa|compan|proveedor|supplier|organiza|tenant|negocio|tienda|store|sucursal|branch|sede|oficina/, "building"],
  [/ciudad|city|pais|country|direccion|address|ubicacion|location|region|zona/, "pin"],
  [/curso|course|leccion|lesson|clase|materia|subject|libro|book|matricula/, "book"],
  [/rol|role|permiso|permission|acceso|access|credencial/, "key"],
  [/log|auditoria|audit|historial|history|movimiento|kardex/, "layers"],
  [/proyecto|project|tarea|task|ticket|incidencia|issue|caso/, "check"],
  [/calificacion|rating|valoracion|puntuacion|score|favorit/, "star"],
];
const iconFor = (name: string) => ICONS.find(([re]) => re.test(name.toLowerCase()))?.[1] ?? "table";

function fieldKind(c: Column, k: Kind): FieldKind {
  const n = c.name.toLowerCase();
  if (k.k === "int" || k.k === "dec") return MONEY_N.test(n) && !/(id|_id|cantidad|qty|porcentaje|percent|tasa)$/.test(n) ? "money" : k.k;
  if (k.k === "text") {
    if (EMAIL_N.test(n)) return "email";
    if (PASS_N.test(n)) return "password";
    if (URL_N.test(n)) return "url";
    if (PHONE_N.test(n)) return "phone";
    if (/^colou?r/.test(n)) return "color";
    if (DATE_N.test(n) && !(k.max && k.max < 10) && !/(hora|time)$/.test(n)) return CREATED_N.test(n) || UPDATED_N.test(n) || /_at$|hora/.test(n) ? "datetime" : "date";
    if (LONG_N.test(n)) return k.max && k.max <= 80 ? "text" : "longtext";
    return k.max && k.max > 255 ? "longtext" : "text";
  }
  return k.k;
}

// ── Construcción del modelo de app ───────────────────────────────────────
export function buildApp(schema: Schema): AppModel {
  const outgoing = (t: Table) => schema.relations.filter((r) => r.fromTable === t.id && r.fromColumns.length > 0);

  const isJunction = (t: Table) => {
    const rels = outgoing(t).filter((r) => r.fromColumns.length === 1);
    if (rels.length !== 2 || rels[0].fromColumns[0] === rels[1].fromColumns[0]) return false;
    const fkIds = new Set(rels.map((r) => r.fromColumns[0]));
    const pks = t.columns.filter((c) => c.pk);
    const pkOk = (pks.length >= 2 && pks.every((c) => fkIds.has(c.id))) || (pks.length === 1 && !fkIds.has(pks[0].id)) || pks.length === 0;
    const extra = t.columns.filter((c) => !fkIds.has(c.id) && !c.pk && !CREATED_N.test(c.name.toLowerCase()) && !UPDATED_N.test(c.name.toLowerCase()) && !(c.default && !c.notNull));
    return pkOk && extra.length === 0;
  };

  const entities: Entity[] = schema.tables.map((t) => {
    const label = humanize(t.name);
    const pkCols = t.columns.filter((c) => c.pk);
    const fkByCol = new Map<string, Relation>();
    for (const r of outgoing(t)) if (r.fromColumns.length === 1 && !fkByCol.has(r.fromColumns[0])) fkByCol.set(r.fromColumns[0], r);

    const fields: Field[] = t.columns.map((c) => {
      const base = kindOf(c);
      const n = c.name.toLowerCase();
      const fkRel = fkByCol.get(c.id);
      let kind = fieldKind(c, base);
      const chk = readCheck(c.check);
      const options = base.k === "enum" ? base.values : chk.values;
      if (options?.length && !fkRel) kind = "enum";
      const singleIntPk = c.pk && pkCols.length === 1 && !fkRel && (base.k === "int" || /serial|identity/i.test(c.type));
      const auto: Field["auto"] =
        singleIntPk || (c.pk && pkCols.length === 1 && base.k === "uuid") || (c.autoIncrement && !fkRel)
          ? "pk"
          : (CREATED_N.test(n) || (/now|current_timestamp|getdate|sysdatetime|sysdate/i.test(c.default ?? "") && /date|time|text/.test(kind))) && !fkRel
            ? "created"
            : UPDATED_N.test(n) && !fkRel
              ? "updated"
              : null;
      const f: Field = {
        id: c.id,
        col: c,
        label: fkRel ? fkLabel(c.name) : humanize(c.name),
        kind,
        base,
        required: (c.notNull || c.pk) && !auto && c.default === undefined && kind !== "bool",
        auto,
        options,
        min: chk.min ?? (base.k === "int" ? base.min : undefined),
        max: chk.max ?? (base.k === "int" ? base.max : base.k === "dec" ? base.max : undefined),
        maxLen: base.k === "text" ? base.max : undefined,
        scale: base.k === "dec" ? base.scale : base.k === "int" ? 0 : undefined,
      };
      if (fkRel) f.fk = { rel: fkRel, target: fkRel.toTable, targetCol: fkRel.toColumns[0] };
      return f;
    });
    const byCol = new Map(fields.map((f) => [f.id, f]));
    const plain = fields.filter((f) => !f.fk && !["password", "blob", "json"].includes(f.kind));
    const textish = plain.filter((f) => ["text", "email", "enum", "phone"].includes(f.kind));
    const notStatus = (f: Field) => !STATUS_N.test(f.col.name.toLowerCase()) && f.kind !== "enum";
    const byName = (re: RegExp) => textish.find((f) => re.test(f.col.name.toLowerCase()));

    // Nombre visible del registro
    let title: string[] = [];
    const first = byName(FIRST_N);
    const last = byName(LAST_N);
    if (first && last) title = [first.id, last.id];
    else {
      const pick =
        byName(TITLE_EXACT) ??
        textish.find((f) => TITLE_HAS.test(f.col.name.toLowerCase()) && f.kind === "text") ??
        textish.find((f) => f.kind === "email") ??
        plain.find((f) => CODE_N.test(f.col.name.toLowerCase())) ??
        textish.find((f) => f.col.unique && f.kind === "text" && notStatus(f)) ??
        textish.find((f) => f.kind === "text" && f.auto === null && notStatus(f) && !(f.maxLen !== undefined && f.maxLen < 3) && !DATE_N.test(f.col.name.toLowerCase())) ??
        (pkCols.length ? undefined : plain.find((f) => f.kind === "longtext" || f.kind === "text"));
      if (pick) title = [pick.id];
    }
    const status = plain.find((f) => !title.includes(f.id) && (f.kind === "enum" || (f.kind === "text" && STATUS_N.test(f.col.name.toLowerCase()))))?.id;
    const personish = PERSON_T.test(t.name.toLowerCase()) || (!!first && !!last);
    const email = textish.find((f) => f.kind === "email" && !title.includes(f.id));
    const phone = textish.find((f) => f.kind === "phone");
    const firstFk = fields.find((f) => f.fk && f.fk.target !== t.id);
    const subtitle = title.length ? (email ?? phone ?? firstFk)?.id : (firstFk ?? fields.find((f) => ["date", "datetime"].includes(f.kind)))?.id;

    return {
      id: t.id,
      table: t,
      label,
      singular: singular(label),
      icon: iconFor(t.name),
      color: t.color,
      fields,
      byCol,
      pk: fields.filter((f) => f.col.pk),
      title,
      subtitle,
      status,
      layout: title.length && (personish || !!email) ? "cards" : "table",
      junction: isJunction(t),
      children: [],
      many: [],
    };
  });
  const byId = new Map(entities.map((e) => [e.id, e]));

  // Relaciones vistas desde el padre: pestañas 1:N, secciones 1:1 y etiquetas N:M
  for (const e of entities) {
    if (e.junction) {
      const [a, b] = outgoing(e.table).filter((r) => r.fromColumns.length === 1);
      for (const [self, other] of [
        [a, b],
        [b, a],
      ]) {
        const owner = byId.get(self.toTable);
        const target = byId.get(other.toTable);
        if (!owner || !target) continue;
        const both = self.toTable === other.toTable;
        owner.many.push({
          id: `${e.id}:${self.id}`,
          junction: e.id,
          self,
          other,
          target: target.id,
          label: both ? `${e.label} · ${fkLabel(e.table.columns.find((c) => c.id === other.fromColumns[0])?.name ?? "")}` : target.label,
        });
      }
      continue;
    }
    for (const r of outgoing(e.table)) {
      if (r.fromColumns.length !== 1) continue;
      const parent = byId.get(r.toTable);
      if (!parent) continue;
      const fkCol = r.fromColumns[0];
      const card = cardinality(schema, r);
      const same = schema.relations.filter((x) => x.toTable === parent.id && x.fromTable === e.id).length > 1;
      const colName = e.table.columns.find((c) => c.id === fkCol)?.name ?? "";
      const label = e.id === parent.id ? `${e.label} · ${fkLabel(colName)}` : same ? `${e.label} · ${fkLabel(colName)}` : card.one ? e.singular : e.label;
      parent.children.push({ kind: card.one ? "one" : "many", rel: r, table: e.id, fkCol, refCol: r.toColumns[0], label });
    }
  }
  return { schema, entities, byId };
}

// ── Datos ────────────────────────────────────────────────────────────────
const pad = (n: number) => String(n).padStart(2, "0");
export const fmtDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fmtTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const nowValue = (f: Field, d = new Date()): Cell => (f.kind === "date" ? fmtDate(d) : f.kind === "time" ? fmtTime(d) : `${fmtDate(d)} ${fmtTime(d)}`);

let seq = 0;
const tmpKey = () => `~${Date.now().toString(36)}${(seq++).toString(36)}`;
export const pkKey = (e: Entity, v: Record<string, Cell>) => (e.pk.length ? JSON.stringify(e.pk.map((f) => v[f.id] ?? null)) : null);

export function buildStore(app: AppModel, seed: number): Store {
  const res = generateData(app.schema, {
    seed,
    rows: (t) => {
      const e = app.byId.get(t.id);
      if (e?.junction) return 22;
      const fks = e?.fields.filter((f) => f.fk).length ?? 0;
      return fks >= 2 ? 24 : fks === 1 ? 16 : 9;
    },
  });
  const store: Store = {};
  for (const td of res.tables) {
    const e = app.byId.get(td.table.id);
    if (!e) continue;
    store[e.id] = td.rows.map((r) => {
      const v = Object.fromEntries(td.table.columns.map((c, i) => [c.id, r[i]]));
      return { k: pkKey(e, v) ?? tmpKey(), v };
    });
  }
  for (const e of app.entities) store[e.id] ??= [];
  return store;
}

// Índices por valor de columna (se recalculan solo cuando cambia la tabla)
const idxCache = new WeakMap<Row[], Map<string, Map<string, Row>>>();
export function lookup(store: Store, table: string, col: string) {
  const rows = store[table] ?? [];
  let byCol = idxCache.get(rows);
  if (!byCol) idxCache.set(rows, (byCol = new Map()));
  let m = byCol.get(col);
  if (!m) {
    m = new Map();
    for (const r of rows) {
      const v = r.v[col];
      if (v !== null && v !== undefined && !m.has(String(v))) m.set(String(v), r);
    }
    byCol.set(col, m);
  }
  return m;
}

export const findRow = (store: Store, table: string, key: string) => store[table]?.find((r) => r.k === key);

export function childRows(store: Store, link: { table: string; fkCol: string; refCol: string }, parent: Row) {
  const v = parent.v[link.refCol];
  if (v === null || v === undefined) return [];
  return (store[link.table] ?? []).filter((r) => r.v[link.fkCol] !== null && String(r.v[link.fkCol]) === String(v));
}

export function linkedRows(store: Store, link: ManyLink, owner: Row) {
  const v = owner.v[link.self.toColumns[0]];
  const tgt = lookup(store, link.target, link.other.toColumns[0]);
  const out: Row[] = [];
  for (const j of store[link.junction] ?? []) {
    if (j.v[link.self.fromColumns[0]] === null || String(j.v[link.self.fromColumns[0]]) !== String(v)) continue;
    const r = tgt.get(String(j.v[link.other.fromColumns[0]]));
    if (r && !out.includes(r)) out.push(r);
  }
  return out;
}

// ── Presentación ─────────────────────────────────────────────────────────
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export function formatValue(f: Field, v: Cell): string {
  if (v === null || v === undefined || v === "") return "—";
  switch (f.kind) {
    case "bool":
      return v === true || v === 1 || v === "1" || v === "true" ? "Sí" : "No";
    case "money": {
      const n = Number(v);
      return Number.isFinite(n) ? `$${n.toLocaleString("es-CO", { minimumFractionDigits: f.scale ?? 0, maximumFractionDigits: f.scale ?? 0 })}` : String(v);
    }
    case "dec":
      return Number(v).toLocaleString("es-CO", { minimumFractionDigits: f.scale ?? 0, maximumFractionDigits: f.scale ?? 2 });
    case "int":
      return Math.abs(Number(v)) >= 10000 ? Number(v).toLocaleString("es-CO") : String(v);
    case "date":
    case "datetime": {
      const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(String(v));
      if (!m) return String(v);
      const d = `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}`;
      return f.kind === "datetime" && m[4] ? `${d}, ${m[4]}:${m[5]}` : d;
    }
    case "password":
      return "••••••••";
    case "json":
      return typeof v === "string" ? v.slice(0, 60) : JSON.stringify(v);
    default:
      return String(v);
  }
}

export function titleOf(app: AppModel, e: Entity, row: Row | undefined, store?: Store, depth = 0): string {
  if (!row) return "—";
  if (e.title.length) {
    const vals = e.title.map((id) => row.v[id]).filter((x) => x !== null && x !== undefined && x !== "").map(String);
    // "María Rodríguez" + "Rodríguez" no repite el apellido
    if (vals.length === 2 && vals[0].endsWith(vals[1])) vals.pop();
    const s = vals.join(" ");
    if (s) return s.length > 80 ? `${s.slice(0, 78)}…` : s;
  }
  const pk = e.pk.map((f) => row.v[f.id]).filter((x) => x !== null && x !== undefined);
  if (e.pk.length === 1 && pk.length) {
    const f = e.pk[0];
    if (f.fk && store && depth < 3) return refTitle(app, f, pk[0], store, depth + 1);
    const v = String(pk[0]);
    return `${e.singular} #${v.length > 12 ? v.slice(0, 8) : v}`;
  }
  // Llave compuesta: nombres de los padres ("Pedido #3 · Termo")
  if (pk.length) return e.pk.map((f) => (f.fk && depth < 3 ? refTitle(app, f, row.v[f.id], store, depth + 1) : String(row.v[f.id]))).join(" · ");
  return e.singular;
}

/** Nombre del registro al que apunta una FK. */
export function refTitle(app: AppModel, f: Field, v: Cell, store?: Store, depth = 0) {
  if (v === null || v === undefined) return "—";
  if (!f.fk || !store) return String(v);
  const target = app.byId.get(f.fk.target)!;
  const r = lookup(store, target.id, f.fk.targetCol).get(String(v));
  return r ? titleOf(app, target, r, store, depth) : `#${v}`;
}

export function subtitleOf(app: AppModel, store: Store, e: Entity, row: Row) {
  if (!e.subtitle) return "";
  const f = e.byCol.get(e.subtitle)!;
  return f.fk ? refTitle(app, f, row.v[f.id], store) : row.v[f.id] === null ? "" : formatValue(f, row.v[f.id]);
}

/** Campos que se muestran en listas (sin llaves técnicas ni textos largos). */
export function listFields(e: Entity, max = 5) {
  return e.fields
    .filter((f) => !e.title.includes(f.id) && f.id !== e.status && f.id !== e.subtitle && f.auto !== "pk" && f.auto !== "updated" && !["password", "blob", "json", "longtext", "uuid"].includes(f.kind))
    .slice(0, max);
}

// ── Formularios ──────────────────────────────────────────────────────────
export type FormValue = string | boolean | null;
export type FormValues = Record<string, FormValue>;

export function toForm(f: Field, v: Cell): FormValue {
  if (f.kind === "bool") return v === true || v === 1 || v === "1" || v === "true";
  if (v === null || v === undefined) return "";
  if (f.kind === "datetime") return String(v).replace(" ", "T").slice(0, 16);
  if (f.kind === "dec" || f.kind === "money") return typeof v === "number" ? v.toFixed(f.scale ?? 2) : String(v);
  return String(v);
}

export function fromForm(f: Field, v: FormValue): Cell {
  if (f.kind === "bool") return !!v;
  if (v === null || v === "") return null;
  const s = String(v);
  if (f.fk) {
    const target = f.base.k === "int" || f.base.k === "dec" ? Number(s) : s;
    return typeof target === "number" && Number.isNaN(target) ? s : target;
  }
  if (["int", "dec", "money"].includes(f.kind) || f.base.k === "int" || f.base.k === "dec") {
    const n = Number(s.replace(/\s/g, "").replace(",", "."));
    return Number.isFinite(n) ? n : s;
  }
  if (f.kind === "datetime") return s.length === 16 ? `${s.replace("T", " ")}:00` : s.replace("T", " ");
  if (f.kind === "text" || f.kind === "email" || f.kind === "phone" || f.kind === "url") return s.trim();
  return s;
}

function parseDefault(f: Field): Cell | undefined {
  const d = f.col.default?.trim();
  if (!d) return undefined;
  if (/now|current_timestamp|getdate|sysdatetime|sysdate|current_date|localtimestamp/i.test(d)) return nowValue(f);
  const s = /^N?'((?:[^']|'')*)'(::.*)?$/.exec(d);
  if (s) return s[1].replace(/''/g, "'");
  if (/^\(*\s*(true|false)\s*\)*$/i.test(d)) return /true/i.test(d);
  const n = /^\(*\s*(-?\d+(?:\.\d+)?)\s*\)*$/.exec(d);
  if (n) return f.kind === "bool" ? n[1] !== "0" : Number(n[1]);
  return undefined;
}

/** Valores iniciales de un formulario nuevo (defaults del modelo). */
export function emptyForm(e: Entity, preset: Record<string, Cell> = {}): FormValues {
  const out: FormValues = {};
  for (const f of e.fields) {
    const v = preset[f.id] !== undefined ? preset[f.id] : f.auto ? null : (parseDefault(f) ?? null);
    out[f.id] = toForm(f, v ?? null);
  }
  return out;
}

export type Errors = Record<string, string>;

export function validate(app: AppModel, store: Store, e: Entity, values: FormValues, editing: Row | null): Errors {
  const err: Errors = {};
  const cells: Record<string, Cell> = {};
  for (const f of e.fields) {
    if (f.auto && (!editing || f.auto !== "pk")) continue;
    if (editing && f.col.pk) continue;
    const raw = values[f.id];
    const v = fromForm(f, raw ?? null);
    cells[f.id] = v;
    if (v === null) {
      if (f.required) err[f.id] = "Completa este campo";
      continue;
    }
    if (f.fk) {
      const ok = lookup(store, f.fk.target, f.fk.targetCol).has(String(v));
      if (!ok) err[f.id] = `No existe ese ${app.byId.get(f.fk.target)?.singular.toLowerCase() ?? "registro"}`;
      continue;
    }
    if (["int", "dec", "money"].includes(f.kind) || f.base.k === "int" || f.base.k === "dec") {
      if (typeof v !== "number") {
        err[f.id] = f.base.k === "int" ? "Debe ser un número entero" : "Debe ser un número";
        continue;
      }
      if (f.base.k === "int" && !Number.isInteger(v)) err[f.id] = "Debe ser un número entero";
      else if (f.min !== undefined && v < f.min) err[f.id] = `Debe ser mayor o igual a ${Math.ceil(f.min)}`;
      else if (f.max !== undefined && v > f.max) err[f.id] = `Debe ser menor o igual a ${Math.floor(f.max)}`;
      continue;
    }
    const s = String(v);
    if (f.options?.length && !f.options.map(String).includes(s)) err[f.id] = "Elige una de las opciones";
    else if (f.maxLen !== undefined && s.length > f.maxLen) err[f.id] = `Máximo ${f.maxLen} caracteres (tiene ${s.length})`;
    else if (f.kind === "json") {
      try {
        JSON.parse(s);
      } catch {
        err[f.id] = "No es un JSON válido";
      }
    } else if (f.kind === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(s)) err[f.id] = "Usa el formato AAAA-MM-DD";
  }
  // UNIQUE de una columna
  const rows = (store[e.id] ?? []).filter((r) => r !== editing);
  for (const f of e.fields) {
    if (err[f.id] || !(f.col.unique || (f.col.pk && e.pk.length === 1)) || f.auto === "pk") continue;
    const v = cells[f.id];
    if (v === null || v === undefined) continue;
    if (rows.some((r) => r.v[f.id] !== null && r.v[f.id] !== undefined && String(r.v[f.id]) === String(v))) err[f.id] = `Ya existe un ${e.singular.toLowerCase()} con este valor`;
  }
  // PK compuesta
  if (!editing && e.pk.length > 1 && e.pk.every((f) => !err[f.id] && cells[f.id] !== null && cells[f.id] !== undefined)) {
    const k = JSON.stringify(e.pk.map((f) => cells[f.id]));
    if (rows.some((r) => r.k === k)) err[e.pk[0].id] = "Ya existe un registro con esta combinación";
  }
  return err;
}

// ── Operaciones ──────────────────────────────────────────────────────────
function cellsFrom(e: Entity, values: FormValues) {
  return Object.fromEntries(e.fields.map((f) => [f.id, fromForm(f, values[f.id] ?? null)]));
}

function fillAuto(e: Entity, rows: Row[], v: Record<string, Cell>) {
  for (const f of e.fields) {
    if (f.auto === "pk" && (v[f.id] === null || v[f.id] === undefined)) {
      if (f.base.k === "uuid" || /uuid|uniqueidentifier/i.test(f.col.type)) v[f.id] = globalThis.crypto?.randomUUID?.() ?? tmpKey();
      else v[f.id] = rows.reduce((m, r) => Math.max(m, Number(r.v[f.id]) || 0), 0) + 1;
    } else if ((f.auto === "created" || f.auto === "updated") && (v[f.id] === null || v[f.id] === undefined)) v[f.id] = nowValue(f);
    else if ((v[f.id] === null || v[f.id] === undefined) && f.col.default !== undefined) v[f.id] = parseDefault(f) ?? null;
  }
  return v;
}

export function insertRow(e: Entity, store: Store, values: FormValues | Record<string, Cell>, raw = true) {
  const rows = store[e.id] ?? [];
  const v = fillAuto(e, rows, raw ? cellsFrom(e, values as FormValues) : { ...(values as Record<string, Cell>) });
  const row: Row = { k: pkKey(e, v) ?? tmpKey(), v };
  return { store: { ...store, [e.id]: [row, ...rows] }, row };
}

export function updateRow(e: Entity, store: Store, row: Row, values: FormValues) {
  const v = { ...row.v };
  for (const f of e.fields) {
    if (f.col.pk || f.auto === "created" || f.auto === "pk") continue;
    if (f.auto === "updated") v[f.id] = nowValue(f);
    else v[f.id] = fromForm(f, values[f.id] ?? null);
  }
  const next: Row = { k: row.k, v };
  return { store: { ...store, [e.id]: (store[e.id] ?? []).map((r) => (r === row ? next : r)) }, row: next };
}

export type DeletePlan = {
  root: { table: string; keys: string[] };
  deletes: Map<string, Set<string>>;
  nulls: { table: string; key: string; cols: string[]; action: "SET NULL" | "SET DEFAULT" }[];
  blockers: { table: string; count: number; rel: Relation; why: "restrict" | "notnull" }[];
};

export function planDelete(app: AppModel, store: Store, table: string, keys: string[]): DeletePlan {
  const deletes = new Map<string, Set<string>>([[table, new Set(keys)]]);
  const nulls: DeletePlan["nulls"] = [];
  const pending: { rel: Relation; rows: Row[] }[] = [];
  const blockers: DeletePlan["blockers"] = [];
  const queue: [string, Row[]][] = [[table, (store[table] ?? []).filter((r) => keys.includes(r.k))]];
  while (queue.length) {
    const [tid, parents] = queue.shift()!;
    for (const rel of app.schema.relations.filter((r) => r.toTable === tid)) {
      const sigs = new Set(parents.map((p) => JSON.stringify(rel.toColumns.map((c) => (p.v[c] === null ? null : String(p.v[c]))))));
      const kids = (store[rel.fromTable] ?? []).filter((r) => {
        if (rel.fromColumns.some((c) => r.v[c] === null || r.v[c] === undefined)) return false;
        return sigs.has(JSON.stringify(rel.fromColumns.map((c) => String(r.v[c]))));
      });
      if (!kids.length) continue;
      const action = rel.onDelete ?? "NO ACTION";
      const set = deletes.get(rel.fromTable) ?? new Set<string>();
      if (action === "CASCADE") {
        const fresh = kids.filter((r) => !set.has(r.k));
        fresh.forEach((r) => set.add(r.k));
        deletes.set(rel.fromTable, set);
        if (fresh.length) queue.push([rel.fromTable, fresh]);
      } else if (action === "SET NULL" || action === "SET DEFAULT") {
        const child = app.byId.get(rel.fromTable)!;
        const bad = action === "SET NULL" && rel.fromColumns.some((c) => child.byCol.get(c)?.col.notNull || child.byCol.get(c)?.col.pk);
        if (bad) blockers.push({ table: rel.fromTable, count: kids.length, rel, why: "notnull" });
        else for (const r of kids) nulls.push({ table: rel.fromTable, key: r.k, cols: rel.fromColumns, action });
      } else pending.push({ rel, rows: kids });
    }
  }
  for (const p of pending) {
    const gone = deletes.get(p.rel.fromTable);
    const left = p.rows.filter((r) => !gone?.has(r.k));
    if (left.length) blockers.push({ table: p.rel.fromTable, count: left.length, rel: p.rel, why: "restrict" });
  }
  return { root: { table, keys }, deletes, nulls: nulls.filter((n) => !deletes.get(n.table)?.has(n.key)), blockers };
}

export function applyDelete(app: AppModel, store: Store, plan: DeletePlan): Store {
  const next: Store = { ...store };
  for (const n of plan.nulls) {
    const e = app.byId.get(n.table)!;
    next[n.table] = next[n.table].map((r) => {
      if (r.k !== n.key) return r;
      const v = { ...r.v };
      for (const c of n.cols) v[c] = n.action === "SET DEFAULT" ? (parseDefault(e.byCol.get(c)!) ?? null) : null;
      return { k: r.k, v };
    });
  }
  for (const [t, keys] of plan.deletes) next[t] = next[t].filter((r) => !keys.has(r.k));
  return next;
}

/** Reemplaza los enlaces N:M de un registro por los indicados (llaves de filas destino). */
export function setLinks(app: AppModel, store: Store, link: ManyLink, owner: Row, targets: Row[]) {
  const j = app.byId.get(link.junction)!;
  const sc = link.self.fromColumns[0];
  const oc = link.other.fromColumns[0];
  const ownerVal = owner.v[link.self.toColumns[0]];
  const want = new Map(targets.map((t) => [String(t.v[link.other.toColumns[0]]), t]));
  const rows = store[j.id] ?? [];
  const mine = rows.filter((r) => r.v[sc] !== null && String(r.v[sc]) === String(ownerVal));
  const have = new Set(mine.map((r) => String(r.v[oc])));
  const removed = mine.filter((r) => !want.has(String(r.v[oc])));
  let next: Store = { ...store, [j.id]: rows.filter((r) => !removed.includes(r)) };
  const added: Row[] = [];
  for (const [val, t] of want) {
    if (have.has(val)) continue;
    const v: Record<string, Cell> = Object.fromEntries(j.fields.map((f) => [f.id, null]));
    v[sc] = ownerVal;
    v[oc] = t.v[link.other.toColumns[0]];
    const res = insertRow(j, next, v, false);
    next = res.store;
    added.push(res.row);
  }
  return { store: next, added, removed };
}

// ── SQL equivalente ──────────────────────────────────────────────────────
const where = (e: Entity, row: Row, d: Dialect) => {
  const cols = e.pk.length ? e.pk.map((f) => f.col) : e.table.columns.filter((c) => row.v[c.id] !== null);
  return cols.map((c) => `${q(c.name, d)} = ${sqlLiteral(row.v[c.id], c, d)}`).join(" AND ");
};

export function sqlInsert(e: Entity, row: Row, d: Dialect) {
  const cols = e.table.columns.filter((c) => !(e.byCol.get(c.id)?.auto === "pk") && row.v[c.id] !== null && row.v[c.id] !== undefined);
  return `INSERT INTO ${tableName(e.table, d)} (${cols.map((c) => q(c.name, d)).join(", ")})\nVALUES (${cols.map((c) => sqlLiteral(row.v[c.id], c, d)).join(", ")});`;
}

export function sqlUpdate(e: Entity, before: Row, after: Row, d: Dialect) {
  const changed = e.table.columns.filter((c) => JSON.stringify(before.v[c.id]) !== JSON.stringify(after.v[c.id]));
  if (!changed.length) return `-- Sin cambios en ${e.table.name}`;
  return `UPDATE ${tableName(e.table, d)}\nSET ${changed.map((c) => `${q(c.name, d)} = ${sqlLiteral(after.v[c.id], c, d)}`).join(",\n    ")}\nWHERE ${where(e, before, d)};`;
}

export function sqlDelete(app: AppModel, store: Store, plan: DeletePlan, d: Dialect) {
  const e = app.byId.get(plan.root.table)!;
  const rows = (store[e.id] ?? []).filter((r) => plan.root.keys.includes(r.k));
  const lines = rows.map((r) => `DELETE FROM ${tableName(e.table, d)} WHERE ${where(e, r, d)};`);
  for (const [t, keys] of plan.deletes) if (t !== e.id || keys.size > plan.root.keys.length) lines.push(`-- ON DELETE CASCADE: también se borran ${t === e.id ? keys.size - plan.root.keys.length : keys.size} fila(s) de ${app.byId.get(t)?.table.name}`);
  const byTable = new Map<string, number>();
  for (const n of plan.nulls) byTable.set(n.table, (byTable.get(n.table) ?? 0) + 1);
  for (const [t, n] of byTable) lines.push(`-- ON DELETE SET NULL: ${n} fila(s) de ${app.byId.get(t)?.table.name} quedan sin referencia`);
  return lines.join("\n");
}

export function sqlLinks(app: AppModel, link: ManyLink, added: Row[], removed: Row[], d: Dialect) {
  const j = app.byId.get(link.junction)!;
  return [...removed.map((r) => `DELETE FROM ${tableName(j.table, d)} WHERE ${where(j, r, d)};`), ...added.map((r) => sqlInsert(j, r, d))].join("\n") || "-- Sin cambios";
}

/** SELECT que alimenta la lista: un LEFT JOIN por cada llave foránea mostrada con su nombre. */
export function sqlSelect(app: AppModel, e: Entity, d: Dialect) {
  const used = new Set<string>();
  const alias = (name: string) => {
    const base = name.replace(/^.*\./, "").replace(/[^a-z]/gi, "").slice(0, 1).toLowerCase() || "t";
    let a = base;
    for (let i = 2; used.has(a); i++) a = `${base}${i}`;
    used.add(a);
    return a;
  };
  const me = alias(e.table.name);
  const cols: string[] = [];
  const joins: string[] = [];
  for (const f of e.fields) {
    if (f.kind === "password" || f.kind === "blob") continue;
    if (f.fk) {
      const t = app.byId.get(f.fk.target);
      const tc = t?.table.columns.find((c) => c.id === f.fk!.targetCol);
      if (t && tc && t.title.length) {
        const a = alias(t.table.name);
        joins.push(`LEFT JOIN ${tableName(t.table, d)} ${a} ON ${a}.${q(tc.name, d)} = ${me}.${q(f.col.name, d)}`);
        const tcols = t.title.map((id) => t.table.columns.find((c) => c.id === id)!);
        const as = f.label.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "_");
        tcols.forEach((c, i) => cols.push(`${a}.${q(c.name, d)} AS ${q(tcols.length > 1 ? `${as}_${c.name}` : i ? c.name : as, d)}`));
        continue;
      }
    }
    cols.push(`${me}.${q(f.col.name, d)}`);
  }
  return `SELECT ${cols.join(",\n       ")}\nFROM ${tableName(e.table, d)} ${me}${joins.length ? "\n" + joins.join("\n") : ""};`;
}

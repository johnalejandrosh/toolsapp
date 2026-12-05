import { q, tableName } from "./generate";
import { cardinality, colById, type Column, type Dialect, type Relation, type Schema, type Table } from "./model";

/**
 * Simulador de datos de prueba para un diagrama ER.
 *
 * Respeta tipos y longitudes, NOT NULL, PK y UNIQUE (también compuestas),
 * las llaves foráneas (solo valores que existen en la tabla padre, 1:1 sin
 * repetir), los CHECK sencillos (IN, BETWEEN, >, <) y los ENUM de MySQL.
 * Los valores se eligen por el nombre de la columna (email, ciudad,
 * precio…) y quedan coherentes entre sí: el email sale del nombre de la
 * persona, el precio de un ítem copia el del producto, el total del pedido
 * suma sus ítems y las fechas de una fila hija van después de las del padre.
 * Con la misma semilla siempre sale lo mismo.
 */

export type Cell = string | number | boolean | null;
export type TableData = { table: Table; rows: Cell[][] };
export type FakeResult = { tables: TableData[]; warnings: string[]; total: number };
export type FakeOptions = { rows: (t: Table) => number; seed: number; now?: Date };

// ── Azar reproducible ────────────────────────────────────────────────────
class Rng {
  private a: number;
  constructor(seed: number) {
    this.a = seed >>> 0 || 1;
  }
  next() {
    let t = (this.a = (this.a + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(min: number, max: number) {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
  chance(p: number) {
    return this.next() < p;
  }
  digits(n: number) {
    let s = "";
    for (let i = 0; i < n; i++) s += this.int(0, 9);
    return s;
  }
  hex(n: number) {
    let s = "";
    for (let i = 0; i < n; i++) s += "0123456789abcdef"[this.int(0, 15)];
    return s;
  }
  shuffle<T>(arr: T[]) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
}

// ── Vocabulario ──────────────────────────────────────────────────────────
const FIRST = ["María", "José", "Ana", "Luis", "Carmen", "Carlos", "Laura", "Andrés", "Sofía", "Juan", "Valentina", "Diego", "Camila", "Felipe", "Isabella", "Santiago", "Daniela", "Mateo", "Paula", "Sebastián", "Natalia", "Julián", "Mariana", "Alejandro", "Lucía", "Tomás", "Gabriela", "Nicolás", "Sara", "David"];
const LAST = ["García", "Rodríguez", "Martínez", "López", "González", "Hernández", "Pérez", "Sánchez", "Ramírez", "Torres", "Flores", "Rivera", "Gómez", "Díaz", "Morales", "Vargas", "Castro", "Ortiz", "Rojas", "Mendoza", "Herrera", "Jiménez", "Ruiz", "Moreno", "Muñoz", "Álvarez", "Romero", "Suárez", "Castillo", "Restrepo"];
const CITIES = ["Bogotá", "Medellín", "Cali", "Barranquilla", "Cartagena", "Bucaramanga", "Pereira", "Manizales", "Santa Marta", "Cúcuta", "Ibagué", "Villavicencio", "Ciudad de México", "Guadalajara", "Lima", "Quito", "Santiago", "Buenos Aires", "Madrid", "Montevideo"];
const COUNTRIES = ["Colombia", "México", "Perú", "Ecuador", "Chile", "Argentina", "España", "Uruguay"];
const STREETS = ["Calle", "Carrera", "Avenida", "Diagonal", "Transversal"];
const COMPANY_A = ["Grupo", "Comercializadora", "Distribuidora", "Industrias", "Inversiones", "Soluciones", "Servicios", "Tecnologías", "Alimentos", "Logística"];
const COMPANY_B = ["Andina", "del Valle", "Pacífico", "Horizonte", "Nova", "Altamira", "Cóndor", "Sabana", "Delta", "Aurora", "Montes", "Caribe"];
const COMPANY_SUFFIX = ["S.A.S.", "S.A.", "Ltda."];
const PRODUCTS = ["Camiseta", "Pantalón", "Zapatos", "Audífonos", "Teclado", "Mouse", "Monitor", "Lámpara", "Silla", "Mochila", "Reloj", "Cafetera", "Botella", "Cuaderno", "Libro", "Cargador", "Parlante", "Cámara", "Chaqueta", "Gorra", "Taza", "Termo", "Sartén", "Licuadora", "Cojín"];
const PRODUCT_TAIL = ["premium", "pro", "plus", "lite", "eco", "XL", "de algodón", "de cuero", "azul", "gris", "verde", "beige", "edición especial", "2.0"];
const CATEGORIES = ["Electrónica", "Hogar", "Ropa", "Deportes", "Libros", "Juguetes", "Belleza", "Mascotas", "Oficina", "Cocina", "Jardín", "Salud", "Accesorios", "Calzado", "Tecnología", "Música", "Viajes", "Bebés", "Herramientas", "Papelería"];
const TAGS = ["sql", "diseño", "productividad", "react", "viajes", "cocina", "finanzas", "salud", "fotografía", "música", "tutorial", "noticias", "opinión", "ciencia", "deportes"];
const TOPICS = ["bases de datos", "productividad", "diseño de interfaces", "viajar barato", "finanzas personales", "cocina saludable", "TypeScript", "trabajo remoto", "fotografía", "SQL"];
const TITLES = ["Guía práctica de {x}", "10 ideas sobre {x}", "Lo que nadie te dice de {x}", "Cómo empezar con {x}", "{X}: errores comunes", "Por qué me pasé a {x}", "Notas sobre {x}"];
const REVIEWS = ["Muy buen producto, lo recomiendo.", "Llegó a tiempo y bien empacado.", "La calidad es mejor de lo que esperaba.", "Cumple con lo prometido.", "El envío tardó un poco más de lo esperado.", "Excelente atención al cliente.", "Buena relación calidad-precio.", "No era lo que esperaba, pero sirve.", "Lo volvería a comprar.", "El tamaño es perfecto."];
const SENTENCES = [
  "Ideal para el uso diario.",
  "Incluye garantía de un año.",
  "Disponible en varias presentaciones.",
  "Se revisó con el equipo y quedó aprobado.",
  "Pendiente confirmar la fecha de entrega.",
  "El cliente pidió un cambio en la dirección.",
  "Se actualizó la información de contacto.",
  "Funciona bien, aunque la documentación es corta.",
  "Material resistente y fácil de limpiar.",
  "Se envía en un empaque reciclable.",
  "La primera versión salió sin problemas.",
  "Hay que revisar el inventario antes del cierre.",
  "Excelente opción para empezar.",
  "Requiere aprobación del área de compras.",
  "Se coordinó la instalación para la próxima semana.",
  "Buen rendimiento en las pruebas.",
  "Quedó registrado en el sistema.",
  "Se notificó al responsable por correo.",
];
const JOBS = ["Desarrolladora", "Diseñador", "Analista de datos", "Profesora", "Ingeniero", "Fotógrafa", "Contador", "Periodista", "Arquitecta", "Emprendedor"];
const HOBBIES = ["el café", "la montaña", "leer", "el ciclismo", "la fotografía", "cocinar", "viajar", "la música"];
const ROLES = ["Administrador", "Editor", "Lector", "Soporte", "Ventas", "Contabilidad", "Auditor"];
const ACTIONS = ["crear", "editar", "eliminar", "iniciar sesión", "cerrar sesión", "exportar", "aprobar"];
const WORDS = ["general", "nuevo", "principal", "estándar", "especial", "básico", "avanzado", "temporal"];
const EN = new Set(["name", "first", "last", "user", "username", "status", "state", "role", "type", "kind", "method", "title", "body", "description", "comment", "created", "updated", "published", "deleted", "priority", "gender", "content", "message", "action"]);

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const deaccent = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const slugify = (s: string) =>
  deaccent(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const tokens = (name: string) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase()
    .split(/[^a-z0-9ñáéíóú]+/)
    .filter(Boolean);
const singular = (s: string) => s.replace(/(es|s)$/i, "") || s;
const pad = (n: number) => String(n).padStart(2, "0");
const fmtDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fmtTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const DAY = 86_400_000;

/** Entre `min` y `max` frases distintas. */
function sentences(r: Rng, min = 1, max = 2) {
  const n = r.int(min, max);
  const pool = [...SENTENCES];
  const out: string[] = [];
  for (let i = 0; i < n && pool.length; i++) out.push(pool.splice(r.int(0, pool.length - 1), 1)[0]);
  return out.join(" ");
}

// ── Tipo de dato ─────────────────────────────────────────────────────────
export type Kind =
  | { k: "int"; min: number; max: number }
  | { k: "dec"; scale: number; max: number }
  | { k: "bool" }
  | { k: "date" | "datetime" | "time" | "uuid" | "json" | "blob" }
  | { k: "enum"; values: string[] }
  | { k: "text"; max?: number };

export function kindOf(c: Column): Kind {
  const t = c.type.trim().toLowerCase();
  const enumM = /^(enum|set)\s*\((.*)\)/.exec(t);
  if (enumM) return { k: "enum", values: [...c.type.matchAll(/'((?:[^']|'')*)'/g)].map((m) => m[1].replace(/''/g, "'")) };
  if (/^(bool|boolean)\b/.test(t) || /^bit\b(?!\s*\(\s*([2-9]|\d\d))/.test(t) || /^tinyint\s*\(\s*1\s*\)/.test(t)) return { k: "bool" };
  const unsigned = /unsigned/.test(t);
  if (/^tinyint/.test(t)) return { k: "int", min: unsigned ? 0 : -128, max: unsigned ? 255 : 127 };
  if (/^(smallint|int2|smallserial|serial2)\b/.test(t)) return { k: "int", min: -32768, max: 32767 };
  if (/^(mediumint)\b/.test(t)) return { k: "int", min: -8388608, max: 8388607 };
  if (/^(bigint|int8|bigserial|serial8)\b/.test(t)) return { k: "int", min: -9e15, max: 9e15 };
  if (/^(int|integer|int4|serial|serial4)\b/.test(t)) return { k: "int", min: unsigned ? 0 : -2147483648, max: unsigned ? 4294967295 : 2147483647 };
  const num = /^(numeric|decimal|dec|number|money|smallmoney|real|float|double|float4|float8)\b(?:\s*\(\s*(\d+)\s*(?:,\s*(\d+))?\s*\))?/.exec(t);
  if (num) {
    const p = num[2] ? +num[2] : undefined;
    const s = num[3] !== undefined ? +num[3] : /^(numeric|decimal|dec|number)$/.test(num[1]) && p !== undefined ? 0 : 2;
    if (num[1] === "number" && s === 0) return { k: "int", min: 0, max: p ? 10 ** p - 1 : 2147483647 };
    return { k: "dec", scale: s, max: p ? 10 ** (p - s) - 10 ** -s : 1e9 };
  }
  if (/^date$/.test(t)) return { k: "date" };
  if (/^(timestamp|datetime|smalldatetime|datetimeoffset|timestamptz)/.test(t)) return { k: "datetime" };
  if (/^time/.test(t)) return { k: "time" };
  if (/^(uuid|uniqueidentifier)/.test(t)) return { k: "uuid" };
  if (/^jsonb?\b/.test(t)) return { k: "json" };
  if (/^(blob|bytea|binary|varbinary|image|longblob|mediumblob|tinyblob)/.test(t)) return { k: "blob" };
  if (/^integer$/.test(t)) return { k: "int", min: -2147483648, max: 2147483647 };
  const len = /\(\s*(\d+)\s*\)/.exec(t);
  return { k: "text", max: len ? +len[1] : /^(char|nchar|character)\b(?!\s+varying)/.test(t) ? 1 : undefined };
}

/** Lo que dice un CHECK sencillo: valores permitidos y rango. */
export function readCheck(check?: string) {
  const out: { values?: (string | number)[]; min?: number; max?: number; strict?: [boolean, boolean] } = {};
  if (!check) return out;
  const inM = /\bIN\s*\(([^)]*)\)/i.exec(check);
  if (inM && !/\bNOT\s+IN\b/i.test(check)) {
    const vals = [...inM[1].matchAll(/'((?:[^']|'')*)'|(-?\d+(?:\.\d+)?)/g)].map((m) => (m[1] !== undefined ? m[1].replace(/''/g, "'") : +m[2]));
    if (vals.length) out.values = vals;
  }
  const bw = /BETWEEN\s+(-?\d+(?:\.\d+)?)\s+AND\s+(-?\d+(?:\.\d+)?)/i.exec(check);
  if (bw) {
    out.min = +bw[1];
    out.max = +bw[2];
  }
  for (const m of check.matchAll(/(>=|<=|<>|!=|>|<)\s*(-?\d+(?:\.\d+)?)/g)) {
    const v = +m[2];
    if (m[1] === ">=") out.min = Math.max(out.min ?? -Infinity, v);
    if (m[1] === ">") out.min = Math.max(out.min ?? -Infinity, v + 1e-9);
    if (m[1] === "<=") out.max = Math.min(out.max ?? Infinity, v);
    if (m[1] === "<") out.max = Math.min(out.max ?? Infinity, v - 1e-9);
  }
  return out;
}

// ── Plan por columna ─────────────────────────────────────────────────────
type Person = { first: string; last: string };
type RowCtx = {
  i: number;
  person?: Person;
  city?: string;
  title?: string;
  /** Primera fecha de la fila (para que las siguientes vayan después). */
  created?: Date;
  /** Fecha más reciente entre las filas padre elegidas. */
  after?: Date;
  /** Fila padre elegida por cada relación de la fila. */
  parents: Map<string, Cell[]>;
};
type Gen = (r: Rng, ctx: RowCtx) => Cell;

const has = (tk: string[], ...words: string[]) => words.some((w) => tk.includes(w));

const PERSON_T = /client|usuario|user|emplead|employee|persona|person|autor|author|contact|alumn|estudiante|student|paciente|patient|docente|profesor|teacher|vendedor|socio|miembro|member|customer|conductor|driver|huesped|guest|perfil|profile|staff|tecnic|doctor|medic/;
const PRODUCT_T = /product|articul|item|servicio|service|plato|menu|libro|book/;
const CATEGORY_T = /categor|genero|departament|area|seccion|section/;
const TAG_T = /tag|etiqueta|label/;
const COMPANY_T = /empresa|compan|proveedor|supplier|vendor|organiza|tenant|negocio|tienda|store|banco|bank|marca|brand/;
const PLACE_T = /bodega|warehouse|almacen|sede|sucursal|branch|oficina|office/;
const ORDER_T = /pedido|orden|order|compra|venta|sale|factura|invoice|envio|shipment/;
const PAY_T = /pago|payment|transac|cobro/;
const TASK_T = /ticket|tarea|task|incidencia|issue|caso/;
const MOVE_T = /movimiento|movement|transaccion|kardex/;
const ROLE_T = /^(rol|role|roles|permiso|permission)/;

function makeGen(t: Table, c: Column, kind: Kind, now: Date): Gen {
  const tk = tokens(c.name);
  const n = tk.join("_");
  const tn = tokens(t.name).join("_");
  const en = tk.some((w) => EN.has(w));
  const chk = readCheck(c.check);
  const maxLen = kind.k === "text" ? kind.max : undefined;
  const fit = (s: string) => (maxLen && s.length > maxLen ? s.slice(0, maxLen) : s);
  const def = c.default?.trim().replace(/^\((.*)\)$/, "$1").replace(/^\((.*)\)$/, "$1").replace(/^N'/, "'");
  const lit = def && /^'.*'$/.test(def) ? def.slice(1, -1).replace(/''/g, "'") : undefined;
  const choose = (list: readonly string[]) => {
    const all = lit && !list.includes(lit) ? [lit, ...list] : list;
    return (r: Rng) => fit(r.pick(all));
  };
  const person = (r: Rng, ctx: RowCtx) => (ctx.person ??= { first: r.pick(FIRST), last: r.pick(LAST) });
  const city = (r: Rng, ctx: RowCtx) => (ctx.city ??= r.pick(CITIES));

  // 1) Valores cerrados: CHECK … IN (…) y ENUM
  if (chk.values) {
    const vals = chk.values;
    return (r) => r.pick(vals);
  }
  if (kind.k === "enum") return (r) => (kind.values.length ? r.pick(kind.values) : null);

  // 2) Tipos con forma fija
  if (kind.k === "bool") {
    const p = has(tk, "activo", "active", "enabled", "habilitado", "visible", "verificado", "verified", "disponible", "available") ? 0.85 : has(tk, "eliminado", "deleted", "bloqueado", "blocked", "borrado") ? 0.1 : has(tk, "principal", "default", "predeterminado", "favorito") ? 0.3 : 0.5;
    return (r) => r.chance(p);
  }
  if (kind.k === "uuid") return (r) => `${r.hex(8)}-${r.hex(4)}-4${r.hex(3)}-${"89ab"[r.int(0, 3)]}${r.hex(3)}-${r.hex(12)}`;
  if (kind.k === "json") return (r) => JSON.stringify(has(tk, "config", "configuracion", "settings", "preferencias", "preferences") ? { tema: r.pick(["claro", "oscuro"]), idioma: r.pick(["es", "en"]), notificaciones: r.chance(0.7) } : { origen: r.pick(["web", "app", "api"]), version: r.int(1, 5) });
  if (kind.k === "blob") return () => null;

  // 3) Fechas (también TEXT con nombre de fecha, típico de SQLite)
  const dateName = has(tk, "fecha", "date", "at", "en", "creado", "created", "updated", "actualizado", "modificado", "nacimiento", "birth", "vence", "vencimiento", "expira", "expires", "inicio", "fin", "start", "end", "hasta", "desde", "dob", "timestamp", "pagado", "publicado", "published", "deleted", "eliminado");
  if (kind.k === "date" || kind.k === "datetime" || kind.k === "time" || (kind.k === "text" && dateName && !(maxLen && maxLen < 10))) {
    const fmt = (d: Date) => (kind.k === "date" ? fmtDate(d) : kind.k === "time" ? fmtTime(d) : `${fmtDate(d)} ${fmtTime(d)}`);
    const birth = has(tk, "nacimiento", "birth", "dob", "birthday", "cumpleanos");
    const future = has(tk, "vence", "vencimiento", "expira", "expires", "expiry", "fin", "end", "hasta", "until");
    const updated = has(tk, "updated", "actualizado", "modificado", "modified");
    return (r, ctx) => {
      let d: Date;
      if (birth) d = new Date(Date.UTC(r.int(1955, 2006), r.int(0, 11), r.int(1, 28), 12));
      else if (future) d = new Date(now.getTime() + r.int(1, 365) * DAY);
      else {
        const base = updated ? ctx.created : (ctx.created ?? ctx.after);
        const from = base ? base.getTime() : now.getTime() - 730 * DAY;
        const span = base ? Math.min(updated ? 60 : 15, Math.max(0, (now.getTime() - from) / DAY)) : 730;
        d = new Date(Math.min(now.getTime(), from + r.next() * span * DAY));
        if (!base) d.setHours(r.int(7, 22), r.int(0, 59), r.int(0, 59));
        ctx.created ??= d;
      }
      return fmt(d);
    };
  }

  // 4) Números
  if (kind.k === "int" || kind.k === "dec") {
    const isInt = kind.k === "int";
    let lo = 1;
    let hi = 1000;
    let step = 1;
    if (has(tk, "estrellas", "rating", "calificacion", "puntuacion", "puntaje", "score", "stars", "valoracion")) [lo, hi] = [1, 5];
    else if (has(tk, "stock", "existencia", "existencias", "inventario", "disponible") || (has(tk, "cantidad", "quantity") && /existencia|stock|inventar/.test(tn))) [lo, hi] = [0, 500];
    else if (has(tk, "cantidad", "quantity", "qty", "unidades", "units")) [lo, hi] = [1, 10];
    else if (has(tk, "salario", "salary", "sueldo")) [lo, hi, step] = isInt ? [1_300_000, 9_000_000, 10_000] : [1300, 9000, 1];
    else if (has(tk, "precio", "price", "costo", "cost", "valor", "value", "tarifa", "fee")) [lo, hi, step] = isInt ? [1_000, 300_000, 100] : [5, 950, 1];
    else if (has(tk, "total", "monto", "amount", "subtotal", "importe", "saldo", "balance")) [lo, hi, step] = isInt ? [10_000, 2_000_000, 100] : [20, 4500, 1];
    else if (has(tk, "descuento", "discount", "porcentaje", "percent", "tasa", "rate", "iva", "tax", "impuesto")) [lo, hi] = [0, 30];
    else if (has(tk, "edad", "age")) [lo, hi] = [18, 80];
    else if (has(tk, "anio", "ano", "year")) [lo, hi] = [1995, now.getFullYear()];
    else if (has(tk, "mes", "month")) [lo, hi] = [1, 12];
    else if (has(tk, "dia", "day")) [lo, hi] = [1, 28];
    else if (has(tk, "hora", "hour")) [lo, hi] = [0, 23];
    else if (has(tk, "orden", "order", "posicion", "position", "sort", "prioridad", "priority", "nivel", "level", "version")) [lo, hi] = [1, 10];
    else if (has(tk, "lat", "latitud", "latitude")) [lo, hi] = [-4, 12];
    else if (has(tk, "lng", "lon", "longitud", "longitude")) [lo, hi] = [-79, -67];
    else if (has(tk, "peso", "weight")) [lo, hi] = [1, 50];
    else if (has(tk, "telefono", "phone", "celular", "movil")) [lo, hi] = [3_000_000_000, 3_509_999_999];
    else if (has(tk, "visitas", "views", "likes", "intentos", "attempts", "contador", "count", "votos", "votes")) [lo, hi] = [0, 1000];
    if (chk.min !== undefined) lo = Math.max(lo, chk.min);
    if (chk.max !== undefined) hi = Math.min(hi, chk.max);
    if (chk.min !== undefined && chk.max === undefined && hi < lo) hi = lo + 1000;
    if (chk.max !== undefined && chk.min === undefined && lo > hi) lo = hi - 1000;
    const tMin = kind.k === "int" ? kind.min : -kind.max;
    const tMax = kind.max;
    lo = Math.max(lo, tMin);
    hi = Math.min(hi, tMax);
    if (hi < lo) hi = lo;
    if (isInt) {
      const a = Math.ceil(lo);
      const b = Math.floor(hi);
      return (r) => {
        const v = r.int(a, Math.max(a, b));
        return step > 1 ? Math.min(b, Math.max(a, Math.round(v / step) * step)) : v;
      };
    }
    const f = 10 ** kind.scale;
    return (r) => Math.round((lo + r.next() * (hi - lo)) * f) / f;
  }

  // 5) Texto según el nombre
  const lang = <T>(es: T, english: T) => (en ? english : es);
  if (has(tk, "email", "correo", "mail")) {
    return (r, ctx) => {
      const p = person(r, ctx);
      return fit(`${slugify(p.first).replace(/-/g, "")}.${slugify(p.last).replace(/-/g, "")}${ctx.i > 0 && r.chance(0.4) ? r.int(1, 99) : ""}@${r.pick(["example.com", "example.org", "example.net"])}`);
    };
  }
  if (has(tk, "username", "usuario", "login", "nick", "nickname", "handle", "alias") || n === "user_name") {
    return (r, ctx) => {
      const p = person(r, ctx);
      return fit(`${slugify(p.first).replace(/-/g, "")}${slugify(p.last).slice(0, 1)}${r.int(1, 999)}`);
    };
  }
  if (has(tk, "password", "contrasena", "clave", "hash", "pwd")) return (r) => fit(`$2b$10$${r.hex(53)}`);
  if (has(tk, "token", "secret", "secreto", "apikey") || n === "api_key") return (r) => fit(r.hex(32));
  if (n === "first_name" || has(tk, "nombres", "firstname") || n === "primer_nombre") return (r, ctx) => fit(person(r, ctx).first);
  if (n === "last_name" || has(tk, "apellido", "apellidos", "lastname", "surname")) return (r, ctx) => fit(person(r, ctx).last);
  if (has(tk, "razon", "company", "empresa", "compania", "organizacion")) return (r) => fit(`${r.pick(COMPANY_A)} ${r.pick(COMPANY_B)} ${r.pick(COMPANY_SUFFIX)}`);
  if (has(tk, "nombre", "name", "fullname") || n === "full_name" || n === "nombre_completo") {
    if (PERSON_T.test(tn)) return (r, ctx) => fit(`${person(r, ctx).first} ${person(r, ctx).last}`);
    if (PRODUCT_T.test(tn)) return (r) => fit(`${r.pick(PRODUCTS)} ${r.pick(PRODUCT_TAIL)}`);
    if (TAG_T.test(tn)) return (r) => fit(r.pick(TAGS));
    if (CATEGORY_T.test(tn)) return (r) => fit(r.pick(CATEGORIES));
    if (COMPANY_T.test(tn)) return (r) => fit(`${r.pick(COMPANY_A)} ${r.pick(COMPANY_B)}`);
    if (ROLE_T.test(tn)) return (r) => fit(r.pick(ROLES));
    if (PLACE_T.test(tn)) return (r, ctx) => fit(`${cap(singular(t.name.toLowerCase()))} ${city(r, ctx)}`);
    if (/ciudad|city|municipio/.test(tn)) return (r, ctx) => fit(city(r, ctx));
    if (/pais|countr/.test(tn)) return (r) => fit(r.pick(COUNTRIES));
    return (r, ctx) => fit(`${cap(singular(t.name.toLowerCase()))} ${ctx.i + 1}`);
  }
  if (has(tk, "telefono", "phone", "celular", "movil", "mobile", "tel", "whatsapp")) return (r) => (maxLen && maxLen < 16 ? fit(`3${r.digits(9)}`) : `+57 3${r.digits(2)} ${r.digits(3)} ${r.digits(4)}`);
  if (has(tk, "ciudad", "city", "municipio", "localidad")) return (r, ctx) => fit(city(r, ctx));
  if (has(tk, "pais", "country")) return (r) => fit(r.pick(COUNTRIES));
  if (has(tk, "postal", "zip", "postcode")) return (r) => fit(r.digits(6));
  if (has(tk, "direccion", "address", "linea", "line", "calle", "street", "domicilio")) return (r) => fit(`${r.pick(STREETS)} ${r.int(1, 150)} # ${r.int(1, 99)}-${r.int(1, 99)}${r.chance(0.3) ? `, apto ${r.int(1, 20)}0${r.int(1, 4)}` : ""}`);
  if (has(tk, "nit", "rut", "rfc")) return (r) => fit(`9${r.digits(8)}-${r.int(0, 9)}`);
  if (has(tk, "cedula", "documento", "dni", "identificacion", "pasaporte", "passport")) return (r) => fit(r.digits(r.int(8, 10)));
  if (has(tk, "sku")) return (r) => fit(`SKU-${r.digits(5)}`);
  if (has(tk, "referencia", "reference", "ref", "transaccion", "transaction", "autorizacion")) return (r) => fit(`REF-${r.hex(8).toUpperCase()}`);
  if (has(tk, "factura", "invoice", "numero", "number", "consecutivo")) return (r, ctx) => fit(`${singular(t.name).slice(0, 3).toUpperCase()}-${String(ctx.i + 1).padStart(6, "0")}`);
  if (has(tk, "codigo", "code", "cod")) return (r) => fit(`${deaccent(singular(t.name)).replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || "COD"}-${r.digits(4)}`);
  if (has(tk, "placa", "plate", "matricula")) return (r) => `${String.fromCharCode(r.int(65, 90), r.int(65, 90), r.int(65, 90))}${r.digits(3)}`;
  if (has(tk, "titulo", "title", "asunto", "subject", "headline")) {
    return (r, ctx) => {
      const x = r.pick(TOPICS);
      ctx.title = r.pick(TITLES).replace("{x}", x).replace("{X}", cap(x));
      return fit(ctx.title);
    };
  }
  if (has(tk, "slug")) return (r, ctx) => fit(`${slugify(ctx.title ?? `${r.pick(TOPICS)} ${r.pick(TOPICS)}`)}-${ctx.i + 1}`);
  if (has(tk, "avatar", "foto", "photo", "imagen", "image", "logo", "thumbnail", "picture", "img")) return (r) => fit(`https://example.com/img/${r.hex(10)}.jpg`);
  if (has(tk, "url", "website", "web", "sitio", "link", "enlace")) return (r) => fit(`https://example.com/${slugify(r.pick(TOPICS))}`);
  if (has(tk, "ip")) return (r) => `192.168.${r.int(0, 255)}.${r.int(1, 254)}`;
  if (has(tk, "color", "colour")) return (r) => fit(`#${r.hex(6)}`);
  if (has(tk, "moneda", "currency", "divisa")) return choose(["COP", "USD", "EUR", "MXN"]);
  if (has(tk, "idioma", "language", "locale", "lang")) return choose(["es", "en", "pt"]);
  if (has(tk, "timezone", "zona")) return choose(["America/Bogota", "America/Mexico_City", "America/Lima"]);
  if (has(tk, "genero", "gender", "sexo")) return choose(maxLen && maxLen < 4 ? ["F", "M"] : lang(["femenino", "masculino", "otro"], ["female", "male", "other"]));
  if (has(tk, "estado", "status", "state", "situacion")) {
    if (ORDER_T.test(tn)) return choose(lang(["pendiente", "pagado", "enviado", "entregado", "cancelado"], ["pending", "paid", "shipped", "delivered", "cancelled"]));
    if (PAY_T.test(tn)) return choose(lang(["aprobado", "pendiente", "rechazado"], ["approved", "pending", "rejected"]));
    if (TASK_T.test(tn)) return choose(lang(["abierto", "en progreso", "cerrado"], ["open", "in progress", "closed"]));
    return choose(lang(["activo", "inactivo"], ["active", "inactive"]));
  }
  if (has(tk, "rol", "role", "perfil")) return choose(lang(["admin", "editor", "usuario"], ["admin", "editor", "user"]));
  if (has(tk, "metodo", "method", "medio", "forma")) return choose(lang(["tarjeta", "PSE", "efectivo", "transferencia", "Nequi"], ["card", "cash", "transfer", "paypal"]));
  if (has(tk, "plan", "suscripcion", "subscription", "tier")) return choose(lang(["basico", "pro", "empresarial"], ["free", "pro", "enterprise"]));
  if (has(tk, "prioridad", "priority")) return choose(lang(["baja", "media", "alta"], ["low", "medium", "high"]));
  if (has(tk, "tipo", "type", "kind", "clase")) {
    if (MOVE_T.test(tn)) return choose(["entrada", "salida", "ajuste"]);
    if (has(tk, "documento", "document")) return choose(["CC", "CE", "NIT", "PAS"]);
    return choose(lang(["general", "especial", "estándar"], ["standard", "premium", "basic"]));
  }
  if (has(tk, "unidad", "unit", "medida")) return choose(["und", "kg", "lb", "m", "caja"]);
  if (has(tk, "accion", "action", "evento", "event", "operacion")) return choose(lang(ACTIONS, ["create", "update", "delete", "login", "logout", "export"]));
  if (has(tk, "comentario", "comment", "review", "resena", "opinion")) return (r) => fit(/resena|review|opinion|calificac/.test(tn) || PRODUCT_T.test(tn) ? r.pick(REVIEWS) : sentences(r));
  if (has(tk, "body", "contenido", "content", "texto", "text", "cuerpo")) return (r) => fit(/coment|comment/.test(tn) ? `${r.pick(REVIEWS)} ${sentences(r, 0, 1)}`.trim() : sentences(r, 3, 5));
  if (has(tk, "bio", "biografia", "about", "acerca")) return (r, ctx) => fit(`${r.pick(JOBS)} en ${city(r, ctx)}. Me gusta ${r.pick(HOBBIES)}.`);
  if (has(tk, "descripcion", "description", "detalle", "details", "resumen", "summary", "mensaje", "message", "nota", "notas", "notes", "observacion", "observaciones")) return (r) => fit(sentences(r));

  // 6) Lo demás: el default literal o una palabra que quepa
  if (lit) return (r) => (r.chance(0.6) ? fit(lit) : fit(r.pick(WORDS)));
  if (maxLen !== undefined && maxLen <= 3) return (r) => Array.from({ length: maxLen }, () => String.fromCharCode(r.int(65, 90))).join("");
  // Algo reconocible al probar: "Accion 3", "Observacion 7"…
  const label = cap(tk.join(" ") || "valor");
  return (_r, ctx) => fit(`${label} ${ctx.i + 1}`);
}

/** Cuánto nulo dejar en columnas opcionales (más en fechas de borrado). */
function nullRate(c: Column) {
  const tk = tokens(c.name);
  if (has(tk, "deleted", "eliminado", "borrado", "anulado", "cancelado")) return 0.85;
  if (has(tk, "pagado", "paid", "published", "publicado", "verificado", "verified")) return 0.2;
  return 0.12;
}

const isPrice = (n: string) => /^(precio|price|costo|cost|valor|value)(_unit(ario)?|_unidad)?$|^(unit_price|precio_unitario|valor_unitario)$/.test(tokens(n).join("_"));
const isQty = (n: string) => /^(cantidad|quantity|qty|unidades|units)$/.test(tokens(n).join("_"));
const isTotal = (n: string) => /^(total|subtotal|monto|amount|importe|valor_total|monto_total)$/.test(tokens(n).join("_"));

/** Orden de inserción: primero las tablas referenciadas (los ciclos se rompen donde caen). */
function insertOrder(s: Schema) {
  const done = new Set<string>();
  const visiting = new Set<string>();
  const out: Table[] = [];
  const byId = new Map(s.tables.map((t) => [t.id, t]));
  const visit = (t: Table) => {
    if (done.has(t.id) || visiting.has(t.id)) return;
    visiting.add(t.id);
    for (const r of s.relations) if (r.fromTable === t.id && r.toTable !== t.id && byId.has(r.toTable)) visit(byId.get(r.toTable)!);
    visiting.delete(t.id);
    done.add(t.id);
    out.push(t);
  };
  s.tables.forEach(visit);
  return out;
}

/**
 * Filas del padre de `rel` compatibles con los padres ya elegidos en la fila.
 * Ej.: pedidos → clientes y pedidos → direcciones → clientes: solo sirven las
 * direcciones del cliente elegido. `undefined` si no hay nada que cuadrar.
 */
function compatibleRows(s: Schema, rel: Relation, ctx: RowCtx, parent: TableData, data: Map<string, TableData>): number[] | undefined {
  let rows: number[] | undefined;
  for (const [otherId, chosen] of ctx.parents) {
    const other = s.relations.find((x) => x.id === otherId);
    if (!other) continue;
    const link = s.relations.find((x) => x.fromTable === rel.toTable && x.toTable === other.toTable && x.fromColumns.length === 1 && x.toTable !== x.fromTable);
    const grand = data.get(other.toTable);
    if (!link || !grand) continue;
    const fi = parent.table.columns.findIndex((c) => c.id === link.fromColumns[0]);
    const gi = grand.table.columns.findIndex((c) => c.id === link.toColumns[0]);
    if (fi < 0 || gi < 0) continue;
    // `chosen` es la fila ya elegida de la tabla "abuela" (clientes)
    const want = String(chosen[gi]);
    const ok = parent.rows.map((row, i) => (String(row[fi]) === want ? i : -1)).filter((i) => i >= 0);
    rows = rows ? rows.filter((i) => ok.includes(i)) : ok;
  }
  return rows;
}

// ── Generación ───────────────────────────────────────────────────────────
export function generateData(s: Schema, opts: FakeOptions): FakeResult {
  const r = new Rng(opts.seed);
  const now = opts.now ?? new Date();
  const warnings: string[] = [];
  const order = insertOrder(s);
  const data = new Map<string, TableData>();
  const created = new Map<string, (Date | undefined)[]>();
  const pos = new Map<string, number>(order.map((t, i) => [t.id, i]));

  for (const t of order) {
    const want = Math.max(0, Math.min(5000, Math.floor(opts.rows(t))));
    const rows: Cell[][] = [];
    const rowDates: (Date | undefined)[] = [];
    const td: TableData = { table: t, rows };
    data.set(t.id, td);
    created.set(t.id, rowDates);
    if (!want || !t.columns.length) continue;

    const idx = new Map(t.columns.map((c, i) => [c.id, i]));
    const outRels = s.relations.filter((x) => x.fromTable === t.id && x.fromColumns.every((id) => idx.has(id)));
    const fkCols = new Map<string, Relation>();
    for (const rel of outRels) for (const id of rel.fromColumns) if (!fkCols.has(id)) fkCols.set(id, rel);
    const pks = t.columns.filter((c) => c.pk);
    const kinds = t.columns.map(kindOf);
    const gens = t.columns.map((c, i) => makeGen(t, c, kinds[i], now));
    const uniq = t.columns.map((c) => (c.unique || (c.pk && pks.length === 1) ? new Set<string>() : null));
    const pkSeen = new Set<string>();
    const seqCol = t.columns.map((c, i) => !fkCols.has(c.id) && kinds[i].k === "int" && (c.autoIncrement || (c.pk && pks.length === 1)));
    // Precio copiado del padre (p. ej. pedido_items.precio ← productos.precio)
    const copyFrom = new Map<number, { rel: Relation; col: number }>();
    t.columns.forEach((c, i) => {
      if (fkCols.has(c.id) || !isPrice(c.name)) return;
      for (const rel of outRels) {
        const parent = data.get(rel.toTable)?.table;
        const pi = parent?.columns.findIndex((pc) => isPrice(pc.name) && !pc.pk) ?? -1;
        if (parent && pi >= 0 && rel.toTable !== t.id) {
          copyFrom.set(i, { rel, col: pi });
          break;
        }
      }
    });
    // 1:1 → cada fila padre se usa una sola vez. N:1 obligatoria → primero se cubre cada padre
    // (todo pedido tiene al menos un ítem) y luego se reparte al azar.
    const pools = new Map<string, number[]>();
    const cover = new Map<string, number[]>();
    for (const rel of outRels) {
      const parent = data.get(rel.toTable);
      if (rel.toTable === t.id || !parent) continue;
      if (cardinality(s, rel).one) pools.set(rel.id, r.shuffle(parent.rows.map((_, i) => i)));
      else if (rel.fromColumns.some((id) => t.columns[idx.get(id)!].notNull)) cover.set(rel.id, r.shuffle(parent.rows.map((_, i) => i)));
    }
    let limitedBy: string | undefined;

    for (let i = 0, tries = 0; rows.length < want && tries < want * 30; tries++, i = rows.length) {
      const row: Cell[] = new Array(t.columns.length).fill(null);
      const ctx: RowCtx = { i, parents: new Map() };
      let ok = true;

      // a) Llaves foráneas primero: así lo demás puede usar la fila padre
      for (const rel of outRels) {
        const self = rel.toTable === t.id;
        const parent = self ? td : data.get(rel.toTable);
        const nullable = rel.fromColumns.every((id) => !t.columns[idx.get(id)!].notNull && !t.columns[idx.get(id)!].pk);
        const pending = !self && (pos.get(rel.toTable) ?? 0) > (pos.get(t.id) ?? 0);
        let pi: number | undefined;
        // Coherencia entre llaves: si pedidos ya eligió cliente 7, la dirección debe ser de ese cliente
        const linked = parent && !self && !pending ? compatibleRows(s, rel, ctx, parent, data) : undefined;
        if (pending || !parent) pi = undefined;
        else if (linked) {
          if (linked.length && !(nullable && r.chance(0.2))) pi = r.pick(linked);
        }
        else if (pools.has(rel.id)) {
          const pool = pools.get(rel.id)!;
          if (!pool.length) {
            if (nullable) pi = undefined;
            else {
              ok = false;
              limitedBy = data.get(rel.toTable)?.table.name;
              break;
            }
          } else pi = pool.pop();
        } else if (self) {
          // Árbol: las primeras filas son raíces, las demás cuelgan de una anterior
          if (rows.length && !(nullable && (rows.length < Math.max(1, Math.ceil(want * 0.3)) || r.chance(0.3)))) pi = r.int(0, rows.length - 1);
        } else if (cover.get(rel.id)?.length) pi = cover.get(rel.id)!.pop();
        else if (parent.rows.length && !(nullable && r.chance(0.2))) pi = r.int(0, parent.rows.length - 1);
        if (pi === undefined && !nullable && !self && !pending) {
          ok = false;
          limitedBy = data.get(rel.toTable)?.table.name;
          break;
        }
        if (pi !== undefined) {
          const prow = parent!.rows[pi];
          ctx.parents.set(rel.id, prow);
          const pd = created.get(rel.toTable)?.[pi];
          if (pd && (!ctx.after || pd > ctx.after)) ctx.after = pd;
          rel.fromColumns.forEach((id, k) => {
            const ti = parent!.table.columns.findIndex((pc) => pc.id === rel.toColumns[k]);
            row[idx.get(id)!] = ti >= 0 ? prow[ti] : null;
          });
        } else if (self && !nullable) {
          // FK a sí misma obligatoria en la primera fila: se apunta a sí misma
          rel.fromColumns.forEach((id, k) => {
            const ti = t.columns.findIndex((pc) => pc.id === rel.toColumns[k]);
            if (ti >= 0 && seqCol[ti]) row[idx.get(id)!] = rows.length + 1;
          });
        }
      }
      if (!ok) break;

      // b) Resto de columnas
      for (let ci = 0; ci < t.columns.length && ok; ci++) {
        const c = t.columns[ci];
        if (fkCols.has(c.id)) continue;
        if (seqCol[ci]) {
          row[ci] = rows.length + 1;
          continue;
        }
        const copy = copyFrom.get(ci);
        const prow = copy && ctx.parents.get(copy.rel.id);
        if (prow && prow[copy.col] != null) {
          row[ci] = prow[copy.col];
          continue;
        }
        if (!c.notNull && !c.pk && !c.unique && r.chance(nullRate(c))) {
          row[ci] = null;
          // aun así se avanza el contexto (persona, fechas) para que las demás columnas sigan coherentes
          gens[ci](r, ctx);
          continue;
        }
        const set = uniq[ci];
        let v = gens[ci](r, ctx);
        for (let k = 0; set && v !== null && set.has(String(v)) && k < 40; k++) v = gens[ci](r, ctx);
        if (set && v !== null && set.has(String(v))) {
          if (typeof v === "string") {
            const max = kinds[ci].k === "text" ? (kinds[ci] as { max?: number }).max : undefined;
            const suffix = `-${rows.length + 1}`;
            v = max ? v.slice(0, Math.max(0, max - suffix.length)) + suffix : v + suffix;
          } else if (typeof v === "number") {
            ok = false;
            break;
          }
        }
        if (set && v !== null && set.has(String(v))) {
          ok = false;
          break;
        }
        row[ci] = v;
      }
      if (!ok) continue;

      // c) PK compuesta sin repetir (tablas puente)
      if (pks.length > 1) {
        const key = pks.map((c) => String(row[idx.get(c.id)!])).join("\u0001");
        if (pkSeen.has(key)) continue;
        pkSeen.add(key);
      }
      for (let ci = 0; ci < row.length; ci++) if (uniq[ci] && row[ci] !== null) uniq[ci]!.add(String(row[ci]));
      rows.push(row);
      rowDates.push(ctx.created);
    }
    if (rows.length < want) {
      warnings.push(
        limitedBy
          ? `${t.name}: ${rows.length} de ${want} filas (cada fila necesita una fila distinta de ${limitedBy})`
          : `${t.name}: ${rows.length} de ${want} filas (no hay más combinaciones únicas posibles)`,
      );
    }
  }

  // Llaves de ciclos entre tablas: se completan al final
  for (const t of order) {
    const td = data.get(t.id)!;
    for (const rel of s.relations.filter((x) => x.fromTable === t.id && x.toTable !== t.id && (pos.get(x.toTable) ?? 0) > (pos.get(t.id) ?? 0))) {
      const parent = data.get(rel.toTable);
      if (!parent?.rows.length) continue;
      const nullable = rel.fromColumns.every((id) => !colById(t, id)?.notNull);
      for (const row of td.rows) {
        if (nullable && r.chance(0.5)) continue;
        const prow = parent.rows[r.int(0, parent.rows.length - 1)];
        rel.fromColumns.forEach((id, k) => {
          const ci = t.columns.findIndex((c) => c.id === id);
          const pi = parent.table.columns.findIndex((c) => c.id === rel.toColumns[k]);
          if (ci >= 0 && pi >= 0) row[ci] = prow[pi];
        });
      }
      warnings.push(`${t.name} → ${parent.table.name} forma un ciclo: inserta con las llaves foráneas desactivadas o ajusta el orden`);
    }
  }

  // Totales = suma de los ítems (pedidos.total = Σ cantidad × precio)
  for (const td of data.values()) {
    const t = td.table;
    const totals = t.columns.map((c, i) => (isTotal(c.name) && ["dec", "int"].includes(kindOf(c).k) ? i : -1)).filter((i) => i >= 0);
    if (!totals.length) continue;
    for (const rel of s.relations.filter((x) => x.toTable === t.id && x.fromTable !== t.id && x.fromColumns.length === 1)) {
      const child = data.get(rel.fromTable);
      if (!child) continue;
      const qi = child.table.columns.findIndex((c) => isQty(c.name));
      const pi = child.table.columns.findIndex((c) => isPrice(c.name));
      const fi = child.table.columns.findIndex((c) => c.id === rel.fromColumns[0]);
      const ki = t.columns.findIndex((c) => c.id === rel.toColumns[0]);
      if (qi < 0 || pi < 0 || fi < 0 || ki < 0) continue;
      const sums = new Map<string, number>();
      for (const row of child.rows) {
        const k = String(row[fi]);
        sums.set(k, (sums.get(k) ?? 0) + Number(row[qi] ?? 0) * Number(row[pi] ?? 0));
      }
      for (const row of td.rows) {
        const sum = sums.get(String(row[ki]));
        if (sum === undefined) continue;
        for (const ti of totals) {
          const k = kindOf(t.columns[ti]);
          row[ti] = k.k === "dec" ? Math.round(sum * 10 ** k.scale) / 10 ** k.scale : Math.round(sum);
        }
      }
      break;
    }
  }

  const tables = order.map((t) => data.get(t.id)!);
  return { tables, warnings, total: tables.reduce((a, x) => a + x.rows.length, 0) };
}

// ── Salidas ──────────────────────────────────────────────────────────────
/** Texto de un valor tal como se mostraría en la base (decimales con su escala: 3731 → 3731.00). */
export function formatCell(v: Cell, c: Column) {
  if (typeof v !== "number") return String(v);
  const k = kindOf(c);
  return k.k === "dec" ? v.toFixed(k.scale) : String(v);
}

export function sqlLiteral(v: Cell, c: Column, d: Dialect) {
  if (v === null) return "NULL";
  if (typeof v === "boolean") return d === "postgres" || d === "mysql" ? (v ? "TRUE" : "FALSE") : v ? "1" : "0";
  if (typeof v === "number") return formatCell(v, c);
  let s = v.replace(/'/g, "''");
  if (d === "mysql") s = s.replace(/\\/g, "\\\\");
  const unicode = d === "sqlserver" && /^n(var)?char|^ntext/i.test(c.type.trim());
  return `${unicode ? "N" : ""}'${s}'`;
}

export function toInserts(res: FakeResult, d: Dialect) {
  const names: Record<Dialect, string> = { postgres: "PostgreSQL", mysql: "MySQL", sqlite: "SQLite", sqlserver: "SQL Server" };
  const out = [`-- Datos de prueba · ${names[d]} · ${res.total} filas en ${res.tables.filter((x) => x.rows.length).length} tablas`, "-- Las tablas van en orden de dependencias (primero las referenciadas).", ""];
  if (d === "sqlite") out.push("PRAGMA foreign_keys = ON;");
  out.push(d === "postgres" ? "BEGIN;" : d === "mysql" ? "START TRANSACTION;" : "BEGIN TRANSACTION;", "");
  const seq: string[] = [];
  for (const { table: t, rows } of res.tables) {
    if (!rows.length) continue;
    const tn = tableName(t, d);
    const cols = t.columns.map((c) => q(c.name, d)).join(", ");
    const auto = t.columns.find((c) => c.autoIncrement);
    const identity = d === "sqlserver" && auto;
    const overriding = d === "postgres" && auto && !/serial/i.test(auto.type) ? " OVERRIDING SYSTEM VALUE" : "";
    out.push(`-- ${t.name} (${rows.length})`);
    if (identity) out.push(`SET IDENTITY_INSERT ${tn} ON;`);
    for (let i = 0; i < rows.length; i += 500) {
      const chunk = rows.slice(i, i + 500).map((row) => `  (${row.map((v, ci) => sqlLiteral(v, t.columns[ci], d)).join(", ")})`);
      out.push(`INSERT INTO ${tn} (${cols})${overriding} VALUES`, chunk.join(",\n") + ";");
    }
    if (identity) out.push(`SET IDENTITY_INSERT ${tn} OFF;`);
    out.push("");
    if (d === "postgres" && auto) seq.push(`SELECT setval(pg_get_serial_sequence('${tn.replace(/'/g, "''")}', '${auto.name.replace(/'/g, "''")}'), (SELECT MAX(${q(auto.name, d)}) FROM ${tn}));`);
  }
  if (seq.length) out.push("-- Que los próximos ids sigan después de los insertados", ...seq, "");
  out.push(d === "sqlserver" ? "COMMIT TRANSACTION;" : "COMMIT;");
  return out.join("\n") + "\n";
}

export function toJsonData(res: FakeResult) {
  const obj: Record<string, Record<string, Cell>[]> = {};
  for (const { table: t, rows } of res.tables) obj[t.schema ? `${t.schema}.${t.name}` : t.name] = rows.map((row) => Object.fromEntries(t.columns.map((c, i) => [c.name, row[i]])));
  return JSON.stringify(obj, null, 2) + "\n";
}

export function toCsv({ table: t, rows }: TableData) {
  const cell = (v: Cell, c?: Column) => {
    if (v === null) return "";
    const s = c ? formatCell(v, c) : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [t.columns.map((c) => cell(c.name)).join(","), ...rows.map((row) => row.map((v, i) => cell(v, t.columns[i])).join(","))].join("\n") + "\n";
}

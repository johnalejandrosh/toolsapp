"use client";

import { useState } from "react";
import { Icon, type IconName } from "@/components/ui/icons";
import { Btn, C, CrowEnd, linkPath, Note, Sql, useTicker } from "./svg";

/** Lección: los patrones de diseño más usados, con su diagrama animado. */

type Tag = "PK" | "FK" | "PF" | "UQ";
type Ent = { key: string; x: number; y: number; color: string; cols: [string, Tag?][] };
type Rel = { from: [string, number]; to: [string, number]; kind?: "1N" | "11"; label?: string };
type Pattern = { id: string; icon: IconName; title: string; short: string; when: string; how: string; watch: string[]; ents: Ent[]; rels: Rel[]; sql: string };

const EW = 200;
const EH = 30;
const LH = 22;
const ly = (e: Ent, i: number) => e.y + EH + i * LH + LH / 2;
const TAG: Record<Tag, string> = { PK: C.yellow, FK: C.accent, PF: C.peach, UQ: C.teal };

const PATTERNS: Pattern[] = [
  {
    id: "catalogo",
    icon: "tag",
    title: "Tabla catálogo",
    short: "Listas de valores: categorías, estados, tipos",
    when: "Cuando un campo solo puede tomar valores de una lista (categoría, estado, país, tipo de documento) y esa lista puede crecer o tener datos propios (color, orden, si está activa).",
    how: "La lista vive en su propia tabla y la tabla principal guarda solo la llave foránea. Cambiar el nombre de una categoría es un UPDATE de una fila, no de miles.",
    watch: ["Agrega UNIQUE al nombre del catálogo.", "Usa ON DELETE RESTRICT: no se borra una categoría en uso.", "Si son 3 o 4 valores fijos, un CHECK o ENUM basta."],
    ents: [
      { key: "categorias", x: 30, y: 30, color: C.teal, cols: [["id", "PK"], ["nombre", "UQ"], ["activa"]] },
      { key: "productos", x: 330, y: 30, color: C.accent, cols: [["id", "PK"], ["nombre"], ["precio"], ["categoria_id", "FK"], ["estado_id", "FK"]] },
      { key: "estados_producto", x: 30, y: 190, color: C.peach, cols: [["id", "PK"], ["nombre", "UQ"], ["color"]] },
    ],
    rels: [
      { from: ["productos", 3], to: ["categorias", 0], label: "pertenece a" },
      { from: ["productos", 4], to: ["estados_producto", 0], label: "está en" },
    ],
    sql: `CREATE TABLE categorias (
  id     INTEGER PRIMARY KEY,
  nombre VARCHAR(60) NOT NULL UNIQUE,
  activa BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE TABLE estados_producto (
  id     INTEGER PRIMARY KEY,
  nombre VARCHAR(30) NOT NULL UNIQUE,
  color  CHAR(7)
);
CREATE TABLE productos (
  id           INTEGER PRIMARY KEY,
  nombre       VARCHAR(120) NOT NULL,
  precio       DECIMAL(12,2) NOT NULL CHECK (precio >= 0),
  categoria_id INTEGER NOT NULL REFERENCES categorias(id) ON DELETE RESTRICT,
  estado_id    INTEGER NOT NULL REFERENCES estados_producto(id) ON DELETE RESTRICT
);`,
  },
  {
    id: "cabecera",
    icon: "cart",
    title: "Cabecera – detalle",
    short: "Pedidos y sus líneas, facturas e ítems",
    when: "Para cualquier documento con varias líneas: pedidos, facturas, cotizaciones, órdenes de compra, recetas con ingredientes.",
    how: "La cabecera guarda lo que es del documento (cliente, fecha, estado) y cada línea va en la tabla detalle con su FK a la cabecera. El detalle copia el precio del momento: es una foto histórica a propósito.",
    watch: ["Detalle con ON DELETE CASCADE: si se borra el pedido, se van sus líneas.", "Guarda precio_unitario en la línea; el precio del producto cambiará.", "CHECK (cantidad > 0)."],
    ents: [
      { key: "clientes", x: 20, y: 30, color: C.blue, cols: [["id", "PK"], ["nombre"], ["email", "UQ"]] },
      { key: "pedidos", x: 280, y: 30, color: C.accent, cols: [["id", "PK"], ["cliente_id", "FK"], ["fecha"], ["estado"], ["total"]] },
      { key: "pedido_items", x: 540, y: 30, color: C.peach, cols: [["id", "PK"], ["pedido_id", "FK"], ["producto_id", "FK"], ["cantidad"], ["precio_unitario"]] },
      { key: "productos", x: 280, y: 230, color: C.teal, cols: [["id", "PK"], ["nombre"], ["precio"]] },
    ],
    rels: [
      { from: ["pedidos", 1], to: ["clientes", 0], label: "hace" },
      { from: ["pedido_items", 1], to: ["pedidos", 0], label: "tiene" },
      { from: ["pedido_items", 2], to: ["productos", 0], label: "de" },
    ],
    sql: `CREATE TABLE clientes (
  id     INTEGER PRIMARY KEY,
  nombre VARCHAR(80) NOT NULL,
  email  VARCHAR(120) NOT NULL UNIQUE
);
CREATE TABLE productos (
  id     INTEGER PRIMARY KEY,
  nombre VARCHAR(120) NOT NULL,
  precio DECIMAL(12,2) NOT NULL
);
CREATE TABLE pedidos (
  id         INTEGER PRIMARY KEY,
  cliente_id INTEGER NOT NULL REFERENCES clientes(id) ON DELETE RESTRICT,
  fecha      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  estado     VARCHAR(20) NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','pagado','enviado','cancelado')),
  total      DECIMAL(12,2) NOT NULL DEFAULT 0
);
CREATE TABLE pedido_items (
  id              INTEGER PRIMARY KEY,
  pedido_id       INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  producto_id     INTEGER NOT NULL REFERENCES productos(id) ON DELETE RESTRICT,
  cantidad        INTEGER NOT NULL CHECK (cantidad > 0),
  precio_unitario DECIMAL(12,2) NOT NULL
);`,
  },
  {
    id: "nm",
    icon: "link",
    title: "Tabla intermedia (N:M)",
    short: "Estudiantes y cursos, posts y etiquetas",
    when: "Cuando ambos lados tienen muchos del otro: estudiantes y cursos, productos y etiquetas, actores y películas.",
    how: "Una tabla de enlace con una FK a cada lado. Su llave primaria es la pareja, así no se repite la misma combinación. Si la relación tiene datos propios (fecha, nota, rol) van aquí.",
    watch: ["PRIMARY KEY (estudiante_id, curso_id) evita duplicados.", "ON DELETE CASCADE en ambas FKs: si se borra uno, se borran sus enlaces.", "Ponle un nombre del negocio si existe: matriculas, inscripciones."],
    ents: [
      { key: "estudiantes", x: 20, y: 50, color: C.blue, cols: [["id", "PK"], ["nombre"], ["email", "UQ"]] },
      { key: "matriculas", x: 280, y: 30, color: C.accent, cols: [["estudiante_id", "PF"], ["curso_id", "PF"], ["fecha"], ["nota"]] },
      { key: "cursos", x: 540, y: 50, color: C.teal, cols: [["id", "PK"], ["nombre"], ["creditos"]] },
    ],
    rels: [
      { from: ["matriculas", 0], to: ["estudiantes", 0], label: "toma" },
      { from: ["matriculas", 1], to: ["cursos", 0], label: "en" },
    ],
    sql: `CREATE TABLE estudiantes (
  id     INTEGER PRIMARY KEY,
  nombre VARCHAR(80) NOT NULL,
  email  VARCHAR(120) NOT NULL UNIQUE
);
CREATE TABLE cursos (
  id       INTEGER PRIMARY KEY,
  nombre   VARCHAR(80) NOT NULL,
  creditos SMALLINT NOT NULL CHECK (creditos > 0)
);
CREATE TABLE matriculas (
  estudiante_id INTEGER NOT NULL REFERENCES estudiantes(id) ON DELETE CASCADE,
  curso_id      INTEGER NOT NULL REFERENCES cursos(id) ON DELETE CASCADE,
  fecha         DATE NOT NULL DEFAULT CURRENT_DATE,
  nota          DECIMAL(3,1) CHECK (nota BETWEEN 0 AND 5),
  PRIMARY KEY (estudiante_id, curso_id)
);`,
  },
  {
    id: "jerarquia",
    icon: "layers",
    title: "Jerarquía (autorrelación)",
    short: "Categorías con subcategorías, jefes y empleados",
    when: "Para árboles de profundidad variable: categorías y subcategorías, organigramas, comentarios con respuestas, carpetas.",
    how: "La tabla tiene una FK hacia sí misma (padre_id, jefe_id). La raíz tiene NULL. Para recorrer el árbol completo se usa una consulta recursiva (WITH RECURSIVE).",
    watch: ["padre_id debe admitir NULL (la raíz no tiene padre).", "ON DELETE SET NULL o RESTRICT, según si los hijos pueden quedar sueltos.", "Evita ciclos: un nodo no puede ser su propio ancestro."],
    ents: [
      { key: "categorias", x: 50, y: 40, color: C.teal, cols: [["id", "PK"], ["nombre"], ["padre_id", "FK"]] },
      { key: "empleados", x: 380, y: 40, color: C.blue, cols: [["id", "PK"], ["nombre"], ["cargo"], ["jefe_id", "FK"]] },
    ],
    rels: [
      { from: ["categorias", 2], to: ["categorias", 0], label: "padre" },
      { from: ["empleados", 3], to: ["empleados", 0], label: "jefe" },
    ],
    sql: `CREATE TABLE categorias (
  id       INTEGER PRIMARY KEY,
  nombre   VARCHAR(60) NOT NULL,
  padre_id INTEGER REFERENCES categorias(id) ON DELETE SET NULL
);
CREATE TABLE empleados (
  id      INTEGER PRIMARY KEY,
  nombre  VARCHAR(80) NOT NULL,
  cargo   VARCHAR(60) NOT NULL,
  jefe_id INTEGER REFERENCES empleados(id) ON DELETE SET NULL
);`,
  },
  {
    id: "unoauno",
    icon: "user",
    title: "Extensión 1:1",
    short: "Separar datos opcionales o sensibles",
    when: "Cuando una parte de los datos es opcional, se consulta poco, es pesada o más sensible: el perfil de un usuario, los datos fiscales de un cliente, la ficha médica de un paciente.",
    how: "La tabla extendida usa como PK la misma FK al padre: así solo puede haber una fila por usuario. La tabla principal queda pequeña y rápida.",
    watch: ["PK = FK (usuario_id) garantiza el 1:1.", "ON DELETE CASCADE: el perfil no vive sin su usuario.", "No partas tablas sin motivo: 1:1 solo cuando aporta."],
    ents: [
      { key: "usuarios", x: 40, y: 40, color: C.blue, cols: [["id", "PK"], ["email", "UQ"], ["password_hash"], ["created_at"]] },
      { key: "perfiles", x: 360, y: 30, color: C.peach, cols: [["usuario_id", "PF"], ["nombre"], ["bio"], ["avatar_url"], ["fecha_nacimiento"]] },
    ],
    rels: [{ from: ["perfiles", 0], to: ["usuarios", 0], kind: "11", label: "extiende" }],
    sql: `CREATE TABLE usuarios (
  id            INTEGER PRIMARY KEY,
  email         VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE perfiles (
  usuario_id       INTEGER PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
  nombre           VARCHAR(80) NOT NULL,
  bio              TEXT,
  avatar_url       VARCHAR(255),
  fecha_nacimiento DATE
);`,
  },
  {
    id: "historial",
    icon: "calendar",
    title: "Historial de cambios",
    short: "Precios, estados o salarios en el tiempo",
    when: "Cuando necesitas saber cómo era un dato en una fecha: el precio de un producto el mes pasado, el salario de un empleado, el estado de un ticket.",
    how: "La tabla principal guarda el valor actual y una tabla de historial guarda cada versión con su vigencia (desde / hasta). Nunca se sobrescribe el pasado.",
    watch: ["vigente_hasta NULL = versión actual.", "Registra quién hizo el cambio (cambiado_por).", "Para auditar todas las tablas, una bitácora genérica con tabla, registro, acción y datos (JSON)."],
    ents: [
      { key: "productos", x: 40, y: 40, color: C.teal, cols: [["id", "PK"], ["nombre"], ["precio_actual"]] },
      { key: "precios_historial", x: 340, y: 30, color: C.accent, cols: [["id", "PK"], ["producto_id", "FK"], ["precio"], ["vigente_desde"], ["vigente_hasta"], ["cambiado_por"]] },
    ],
    rels: [{ from: ["precios_historial", 1], to: ["productos", 0], label: "versiones" }],
    sql: `CREATE TABLE productos (
  id            INTEGER PRIMARY KEY,
  nombre        VARCHAR(120) NOT NULL,
  precio_actual DECIMAL(12,2) NOT NULL
);
CREATE TABLE precios_historial (
  id            INTEGER PRIMARY KEY,
  producto_id   INTEGER NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
  precio        DECIMAL(12,2) NOT NULL,
  vigente_desde TIMESTAMP NOT NULL,
  vigente_hasta TIMESTAMP,
  cambiado_por  VARCHAR(80)
);`,
  },
  {
    id: "rbac",
    icon: "key",
    title: "Usuarios, roles y permisos",
    short: "Control de acceso por roles (RBAC)",
    when: "En casi cualquier sistema con login donde no todos pueden hacer lo mismo: administradores, editores, lectores…",
    how: "Dos relaciones N:M: un usuario tiene varios roles y un rol agrupa varios permisos. Para saber si alguien puede hacer algo, se recorre usuario → roles → permisos.",
    watch: ["Permisos con un código estable: 'pedidos.crear'.", "Asigna permisos a roles, no a usuarios sueltos.", "En apps multiempresa, el rol suele ser por empresa."],
    ents: [
      { key: "usuarios", x: 20, y: 30, color: C.blue, cols: [["id", "PK"], ["email", "UQ"]] },
      { key: "usuario_roles", x: 280, y: 30, color: C.accent, cols: [["usuario_id", "PF"], ["rol_id", "PF"]] },
      { key: "roles", x: 540, y: 30, color: C.peach, cols: [["id", "PK"], ["nombre", "UQ"]] },
      { key: "rol_permisos", x: 280, y: 180, color: C.accent, cols: [["rol_id", "PF"], ["permiso_id", "PF"]] },
      { key: "permisos", x: 20, y: 180, color: C.teal, cols: [["id", "PK"], ["codigo", "UQ"], ["descripcion"]] },
    ],
    rels: [
      { from: ["usuario_roles", 0], to: ["usuarios", 0] },
      { from: ["usuario_roles", 1], to: ["roles", 0] },
      { from: ["rol_permisos", 0], to: ["roles", 0] },
      { from: ["rol_permisos", 1], to: ["permisos", 0] },
    ],
    sql: `CREATE TABLE usuarios (
  id    INTEGER PRIMARY KEY,
  email VARCHAR(120) NOT NULL UNIQUE
);
CREATE TABLE roles (
  id     INTEGER PRIMARY KEY,
  nombre VARCHAR(40) NOT NULL UNIQUE
);
CREATE TABLE permisos (
  id          INTEGER PRIMARY KEY,
  codigo      VARCHAR(60) NOT NULL UNIQUE,
  descripcion VARCHAR(200)
);
CREATE TABLE usuario_roles (
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  rol_id     INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  PRIMARY KEY (usuario_id, rol_id)
);
CREATE TABLE rol_permisos (
  rol_id     INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permiso_id INTEGER NOT NULL REFERENCES permisos(id) ON DELETE CASCADE,
  PRIMARY KEY (rol_id, permiso_id)
);`,
  },
  {
    id: "multiempresa",
    icon: "building",
    title: "Multiempresa (multi-tenant)",
    short: "Una base para muchos clientes de tu SaaS",
    when: "Cuando tu sistema lo usan varias empresas y cada una solo debe ver sus propios datos.",
    how: "Cada tabla de negocio lleva empresa_id. Todas las consultas filtran por la empresa del usuario. Los datos únicos lo son dentro de la empresa: UNIQUE (empresa_id, email).",
    watch: ["Nunca olvides el filtro empresa_id (algunos motores tienen Row Level Security).", "Índices que empiecen por empresa_id.", "UNIQUE compuestos con empresa_id."],
    ents: [
      { key: "empresas", x: 20, y: 100, color: C.peach, cols: [["id", "PK"], ["nombre"], ["plan"]] },
      { key: "usuarios", x: 300, y: 20, color: C.blue, cols: [["id", "PK"], ["empresa_id", "FK"], ["email"]] },
      { key: "proyectos", x: 300, y: 170, color: C.accent, cols: [["id", "PK"], ["empresa_id", "FK"], ["nombre"]] },
      { key: "tareas", x: 560, y: 170, color: C.teal, cols: [["id", "PK"], ["proyecto_id", "FK"], ["titulo"], ["hecha"]] },
    ],
    rels: [
      { from: ["usuarios", 1], to: ["empresas", 0] },
      { from: ["proyectos", 1], to: ["empresas", 0] },
      { from: ["tareas", 1], to: ["proyectos", 0] },
    ],
    sql: `CREATE TABLE empresas (
  id     INTEGER PRIMARY KEY,
  nombre VARCHAR(120) NOT NULL,
  plan   VARCHAR(20) NOT NULL DEFAULT 'gratis' CHECK (plan IN ('gratis','pro','empresa'))
);
CREATE TABLE usuarios (
  id         INTEGER PRIMARY KEY,
  empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  email      VARCHAR(120) NOT NULL,
  UNIQUE (empresa_id, email)
);
CREATE TABLE proyectos (
  id         INTEGER PRIMARY KEY,
  empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  nombre     VARCHAR(120) NOT NULL
);
CREATE TABLE tareas (
  id          INTEGER PRIMARY KEY,
  proyecto_id INTEGER NOT NULL REFERENCES proyectos(id) ON DELETE CASCADE,
  titulo      VARCHAR(200) NOT NULL,
  hecha       BOOLEAN NOT NULL DEFAULT FALSE
);`,
  },
];

export function LessonPatterns({ onTry }: { onTry: (sql: string, name: string) => void }) {
  const [id, setId] = useState(PATTERNS[0].id);
  const p = PATTERNS.find((x) => x.id === id)!;
  return (
    <div className="space-y-4">
      <p className="text-[13.5px] leading-relaxed text-ctp-subtext1">
        La mayoría de los modelos se arman combinando unos pocos <b className="text-ctp-text">patrones conocidos</b>. Reconocerlos te ahorra reinventar la rueda: elige uno, pasa el mouse por sus tablas y ábrelo en el diagrama para usarlo como punto de partida.
      </p>
      <div className="grid grid-cols-2 gap-2 @2xl:grid-cols-4">
        {PATTERNS.map((x, i) => (
          <button
            key={x.id}
            type="button"
            onClick={() => setId(x.id)}
            className={`flex animate-rise flex-col items-start gap-2 rounded-2xl border p-3 text-left transition ${x.id === id ? "border-accent bg-accent/8 shadow-sm" : "border-[var(--win-line)] hover:-translate-y-0.5 hover:bg-fg/[0.03] hover:shadow-md"}`}
            style={{ animationDelay: `${i * 35}ms` }}
          >
            <span className={`grid size-8 place-items-center rounded-lg ${x.id === id ? "bg-accent text-white" : "bg-fg/[0.06] text-ctp-overlay1"}`}>
              <Icon name={x.icon} className="size-4" />
            </span>
            <span>
              <span className="block text-[12.5px] leading-tight font-semibold">{x.title}</span>
              <span className="mt-0.5 block text-[11px] leading-snug text-ctp-overlay1">{x.short}</span>
            </span>
          </button>
        ))}
      </div>
      <PatternView key={p.id} p={p} onTry={onTry} />
    </div>
  );
}

function PatternView({ p, onTry }: { p: Pattern; onTry: (sql: string, name: string) => void }) {
  const [hover, setHover] = useState<string | null>(null);
  const [playing, setPlaying] = useState(true);
  const [step] = useTicker(playing && !hover, 1700, p.rels.length * 50, undefined);
  const activeRel = playing && !hover ? step % p.rels.length : -1;
  const [showSql, setShowSql] = useState(false);
  const byKey = new Map(p.ents.map((e) => [e.key, e]));
  const W = Math.max(...p.ents.map((e) => e.x + EW)) + (p.rels.some((r) => r.from[0] === r.to[0]) ? 100 : 40);
  const H = Math.max(...p.ents.map((e) => e.y + EH + e.cols.length * LH)) + 30;

  const geo = p.rels.map((r) => {
    const a = byKey.get(r.from[0])!;
    const b = byKey.get(r.to[0])!;
    const self = a === b;
    const aRight = self || a.x < b.x;
    const pa = { x: aRight ? a.x + EW : a.x, y: ly(a, r.from[1]) };
    const pb = { x: self ? b.x + EW : aRight ? b.x : b.x + EW, y: ly(b, r.to[1]) };
    const loop = self ? 46 : a.x === b.x ? 40 : 0;
    if (!self && a.x === b.x) {
      pa.x = a.x + EW;
      pb.x = b.x + EW;
    }
    return { r, a, b, pa, pb, loop, d: loop ? linkPath(pa, pb, loop) : linkPath(pa, pb) };
  });

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-2xl border border-[var(--win-line)] bg-ctp-mantle">
        <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto block h-auto w-full select-none" style={{ maxWidth: Math.round(W * 1.12) }} role="img" aria-label={`Patrón: ${p.title}`}>
          {geo.map((g, i) => {
            const on = activeRel === i || (hover !== null && (g.a.key === hover || g.b.key === hover));
            const dim = (activeRel >= 0 || hover !== null) && !on;
            return (
              <g key={i} opacity={dim ? 0.25 : 1} style={{ transition: "opacity .35s" }} className="lrn-in">
                <path d={g.d} fill="none" stroke={on ? C.accent : C.text} strokeWidth={on ? 2.2 : 1.4} pathLength={1} className="lrn-draw" style={{ animationDelay: `${i * 220}ms`, transition: "stroke .3s" }} />
                <CrowEnd x={g.pb.x} y={g.pb.y} dir={g.pb.x === g.b.x ? 1 : -1} kind="one" color={on ? C.accent : C.text} />
                <CrowEnd x={g.pa.x} y={g.pa.y} dir={g.pa.x === g.a.x ? 1 : -1} kind={g.r.kind === "11" ? "zeroOne" : "zeroMany"} color={on ? C.accent : C.text} />
                {on && (
                  <circle r={4} fill={C.accent}>
                    <animateMotion dur="1.2s" repeatCount="indefinite" path={g.d} />
                  </circle>
                )}
                {g.r.label && (
                  <text
                    x={g.loop ? Math.max(g.pa.x, g.pb.x) + g.loop * 0.78 : (g.pa.x + g.pb.x) / 2}
                    y={g.loop ? (g.pa.y + g.pb.y) / 2 + 4 : Math.min(g.pa.y, g.pb.y) - 8}
                    textAnchor={g.loop ? "start" : "middle"}
                    fontSize={10.5}
                    fontWeight={600}
                    fill={on ? C.accent : C.muted}
                  >
                    {g.r.label}
                  </text>
                )}
              </g>
            );
          })}
          {p.ents.map((e, n) => {
            const h = EH + e.cols.length * LH;
            const lit = hover === e.key || (activeRel >= 0 && (geo[activeRel].a === e || geo[activeRel].b === e));
            return (
              <g key={e.key} className="lrn-in cursor-pointer" style={{ animationDelay: `${n * 120}ms` }} onPointerEnter={() => setHover(e.key)} onPointerLeave={() => setHover(null)}>
                <rect x={e.x - 3} y={e.y - 3} width={EW + 6} height={h + 6} rx={13} fill="none" stroke={C.accent} strokeWidth={2} opacity={lit ? 0.55 : 0} style={{ transition: "opacity .3s" }} />
                <rect x={e.x} y={e.y} width={EW} height={h} rx={10} fill={C.card} stroke={C.line} />
                <path d={`M${e.x} ${e.y + 10}a10 10 0 0 1 10-10h${EW - 20}a10 10 0 0 1 10 10v${EH - 10}h-${EW}z`} fill={e.color} opacity={0.92} />
                <text x={e.x + 10} y={e.y + 19.5} fontSize={12} fontWeight={650} fill="#fff">
                  {e.key}
                </text>
                {e.cols.map(([name, tag], i) => (
                  <g key={name}>
                    {i > 0 && <line x1={e.x + 8} x2={e.x + EW - 8} y1={e.y + EH + i * LH} y2={e.y + EH + i * LH} stroke={C.line} />}
                    <text x={e.x + 10} y={ly(e, i) + 4} fontSize={11.5} fill={C.text} fontFamily="var(--font-mono)" fontWeight={tag === "PK" || tag === "PF" ? 650 : 400}>
                      {name}
                    </text>
                    {tag && (
                      <g>
                        <rect x={e.x + EW - 36} y={ly(e, i) - 8} width={28} height={16} rx={4} fill={`color-mix(in srgb, ${TAG[tag]} 20%, transparent)`} />
                        <text x={e.x + EW - 22} y={ly(e, i) + 3.5} fontSize={9} textAnchor="middle" fontWeight={700} fill={TAG[tag]}>
                          {tag === "PF" ? "PK·FK" : tag}
                        </text>
                      </g>
                    )}
                  </g>
                ))}
              </g>
            );
          })}
        </svg>
      </div>

      <div className="grid gap-3 @3xl:grid-cols-2">
        <Note title="¿Cuándo usarlo?">{p.when}</Note>
        <Note tone="teal" title="¿Cómo funciona?">
          {p.how}
        </Note>
      </div>
      <div className="rounded-xl bg-fg/[0.035] p-3">
        <p className="mb-1.5 text-[12px] font-semibold text-ctp-text">Ten en cuenta</p>
        <ul className="space-y-1">
          {p.watch.map((w, i) => (
            <li key={w} className="flex animate-rise items-start gap-2 text-[12.5px] leading-snug text-ctp-subtext1" style={{ animationDelay: `${i * 70}ms` }}>
              <Icon name="check" className="mt-0.5 size-3.5 shrink-0 text-ctp-green" />
              {w}
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Btn onClick={() => setPlaying((v) => !v)} active={playing}>
          {playing ? "❚❚ Pausar recorrido" : "▶ Recorrer relaciones"}
        </Btn>
        <Btn icon="code" onClick={() => setShowSql((v) => !v)} active={showSql}>
          {showSql ? "Ocultar SQL" : "Ver SQL"}
        </Btn>
        <Btn primary icon="diagram" onClick={() => onTry(p.sql, p.title)}>
          Abrir este patrón en el diagrama
        </Btn>
      </div>
      {showSql && (
        <div className="animate-fade">
          <Sql code={p.sql} />
        </div>
      )}
    </div>
  );
}

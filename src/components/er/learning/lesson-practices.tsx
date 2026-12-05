"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/ui/icons";
import type { Dialect, Schema } from "@/lib/er/model";
import { audit, score, type Finding, type PracticeId } from "@/lib/er/practices";
import { Chips, Sql } from "./svg";

/** Lección: buenas prácticas, con ejemplos mal/bien y la revisión del modelo del usuario. */

type Cat = "todas" | "nombres" | "llaves" | "tipos" | "integridad" | "rendimiento" | "mantenimiento";
type Practice = { id: PracticeId; cat: Exclude<Cat, "todas">; icon: IconName; title: string; short: string; why: string; bad: string; good: string; tips: string[] };

const PRACTICES: Practice[] = [
  {
    id: "nombres",
    cat: "nombres",
    icon: "pencil",
    title: "Nombres claros y consistentes",
    short: "snake_case, sin tildes, siempre igual",
    why: "El modelo lo leen personas durante años. Si cada tabla sigue una convención distinta, las consultas se vuelven adivinanzas y los errores de tipeo se multiplican.",
    bad: `CREATE TABLE Cliente (
  ID int,
  "Nombre Completo" varchar(80),
  teléfono varchar(20),
  idCiudad int
);
CREATE TABLE pedidos_tbl ( ... );`,
    good: `CREATE TABLE clientes (
  id         INTEGER PRIMARY KEY,
  nombre     VARCHAR(80) NOT NULL,
  telefono   VARCHAR(20),
  ciudad_id  INTEGER REFERENCES ciudades(id)
);
CREATE TABLE pedidos ( ... );`,
    tips: ["Minúsculas y snake_case: nombre_completo, fecha_pago.", "Sin espacios, tildes, ñ ni palabras reservadas (user, order, group).", "Tablas en plural (o en singular), pero todas igual.", "Llaves foráneas como <tabla_en_singular>_id: cliente_id, autor_id.", "Sin prefijos ni sufijos inútiles: tbl_, _table, col_."],
  },
  {
    id: "llaves",
    cat: "llaves",
    icon: "key",
    title: "Toda tabla tiene llave primaria",
    short: "Un id estable que nunca cambia",
    why: "Sin PK no hay forma segura de editar o borrar una fila concreta, ni de relacionarla. Lo más práctico es una llave sustituta (id) y declarar los identificadores del negocio como UNIQUE.",
    bad: `CREATE TABLE productos (
  nombre VARCHAR(80),
  precio DECIMAL(10,2)
);
-- ¿Cómo apunto a "Mouse" si hay dos?`,
    good: `CREATE TABLE productos (
  id     INTEGER PRIMARY KEY,
  sku    VARCHAR(20) NOT NULL UNIQUE,
  nombre VARCHAR(80) NOT NULL,
  precio DECIMAL(10,2) NOT NULL
);`,
    tips: ["Usa un id autoincremental (o UUID si los ids se generan fuera de la base o se exponen en URLs).", "Los datos del negocio (cédula, email, SKU) cambian: decláralos UNIQUE, no como PK.", "En tablas intermedias N:M la PK suele ser la pareja de FKs."],
  },
  {
    id: "tipos",
    cat: "tipos",
    icon: "table",
    title: "El tipo correcto para cada dato",
    short: "DECIMAL para dinero, DATE para fechas",
    why: "El tipo define qué valores son válidos, cuánto ocupa y cómo se compara. FLOAT redondea centavos, y una fecha guardada como texto no se puede ordenar ni validar.",
    bad: `CREATE TABLE pagos (
  monto      FLOAT,
  fecha      VARCHAR(20),   -- '05/12/2026'
  aprobado   VARCHAR(3),    -- 'si' / 'no'
  cuotas     VARCHAR(5)
);`,
    good: `CREATE TABLE pagos (
  monto     DECIMAL(12,2) NOT NULL,
  fecha     DATE NOT NULL,
  aprobado  BOOLEAN NOT NULL DEFAULT FALSE,
  cuotas    SMALLINT NOT NULL CHECK (cuotas > 0)
);`,
    tips: ["Dinero: DECIMAL/NUMERIC con 2 decimales, nunca FLOAT o REAL.", "Fechas y horas: DATE, TIMESTAMP (guárdalas en UTC).", "Sí/No: BOOLEAN. Cantidades: INTEGER.", "VARCHAR con un largo razonable; TEXT solo para textos largos."],
  },
  {
    id: "foraneas",
    cat: "llaves",
    icon: "link",
    title: "Declara las llaves foráneas",
    short: "REFERENCES y un ON DELETE pensado",
    why: "Una columna cliente_id sin REFERENCES es solo un número: la base acepta clientes que no existen y deja huérfanos al borrar. Con la FK, la integridad la garantiza el motor, no tu código.",
    bad: `CREATE TABLE pedidos (
  id         INTEGER PRIMARY KEY,
  cliente_id INTEGER   -- puede ser 999 aunque no exista
);`,
    good: `CREATE TABLE pedidos (
  id         INTEGER PRIMARY KEY,
  cliente_id INTEGER NOT NULL
    REFERENCES clientes(id) ON DELETE RESTRICT
);`,
    tips: ["Cada relación del diagrama debe ser una FK real.", "Elige ON DELETE a propósito: CASCADE para detalles (líneas de un pedido), RESTRICT para datos importantes, SET NULL para vínculos opcionales.", "La FK va siempre en el lado “muchos”."],
  },
  {
    id: "obligatorios",
    cat: "integridad",
    icon: "check",
    title: "NOT NULL y DEFAULT por defecto",
    short: "Que lo obligatorio no pueda faltar",
    why: "NULL significa “no se sabe”. Si un dato siempre debe existir, márcalo NOT NULL; si tiene un valor inicial obvio, usa DEFAULT. Así no aparecen filas a medias.",
    bad: `CREATE TABLE usuarios (
  id     INTEGER PRIMARY KEY,
  email  VARCHAR(120),
  activo BOOLEAN,
  rol    VARCHAR(20)
);`,
    good: `CREATE TABLE usuarios (
  id     INTEGER PRIMARY KEY,
  email  VARCHAR(120) NOT NULL,
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  rol    VARCHAR(20) NOT NULL DEFAULT 'lector'
);`,
    tips: ["Empieza pensando que todo es NOT NULL y relaja solo lo que de verdad es opcional.", "Usa DEFAULT para estados iniciales, banderas y fechas (DEFAULT CURRENT_TIMESTAMP).", "Una FK opcional (NULL) expresa una relación 0..1."],
  },
  {
    id: "reglas",
    cat: "integridad",
    icon: "lock",
    title: "Reglas del negocio en la base",
    short: "UNIQUE y CHECK, no solo validación en la app",
    why: "Las apps cambian, se integran scripts y otras apps. Si la regla vive solo en un formulario, tarde o temprano entra un dato inválido. UNIQUE y CHECK protegen siempre.",
    bad: `CREATE TABLE resenas (
  id         INTEGER PRIMARY KEY,
  usuario_id INTEGER,
  producto_id INTEGER,
  estrellas  INTEGER        -- ¿-3? ¿50?
);`,
    good: `CREATE TABLE resenas (
  id          INTEGER PRIMARY KEY,
  usuario_id  INTEGER NOT NULL REFERENCES usuarios(id),
  producto_id INTEGER NOT NULL REFERENCES productos(id),
  estrellas   INTEGER NOT NULL CHECK (estrellas BETWEEN 1 AND 5),
  UNIQUE (usuario_id, producto_id)   -- una reseña por persona
);`,
    tips: ["UNIQUE para lo que no se repite: email, sku, (usuario, producto).", "CHECK para rangos y valores: precio >= 0, estrellas 1..5.", "Valida también en la app (mejor experiencia), pero la última palabra la tiene la base."],
  },
  {
    id: "atomico",
    cat: "integridad",
    icon: "layers",
    title: "Un dato por columna",
    short: "Sin listas ni telefono1, telefono2",
    why: "Guardar varios valores en una columna (o repetir columnas) rompe la primera forma normal: no se puede buscar, validar ni relacionar cada valor. La solución es una tabla hija.",
    bad: `CREATE TABLE clientes (
  id        INTEGER PRIMARY KEY,
  telefono1 VARCHAR(20),
  telefono2 VARCHAR(20),
  telefono3 VARCHAR(20),
  intereses VARCHAR(200)  -- 'sql,react,cocina'
);`,
    good: `CREATE TABLE telefonos (
  id         INTEGER PRIMARY KEY,
  cliente_id INTEGER NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
  numero     VARCHAR(20) NOT NULL,
  tipo       VARCHAR(10) CHECK (tipo IN ('movil','casa','trabajo'))
);
-- intereses: tabla N:M cliente_intereses`,
    tips: ["Si aparece “1, 2, 3” en el nombre de columnas, hay una tabla escondida.", "Listas separadas por comas → relación 1:N o N:M.", "Nombre completo: suele convenir separar nombre y apellido."],
  },
  {
    id: "derivados",
    cat: "mantenimiento",
    icon: "sparkle",
    title: "No guardes lo que se puede calcular",
    short: "Edad no, fecha de nacimiento sí",
    why: "Un dato derivado queda desactualizado en cuanto cambia su origen: la edad envejece, el total no coincide con las líneas. Guárdalo solo si es una foto histórica a propósito (el precio al momento de la venta).",
    bad: `CREATE TABLE personas (
  id               INTEGER PRIMARY KEY,
  fecha_nacimiento DATE,
  edad             INTEGER,       -- ¿y el año que viene?
  nombre_completo  VARCHAR(160)   -- copia de nombre + apellido
);`,
    good: `CREATE TABLE personas (
  id               INTEGER PRIMARY KEY,
  nombre           VARCHAR(80) NOT NULL,
  apellido         VARCHAR(80) NOT NULL,
  fecha_nacimiento DATE NOT NULL
);
-- la edad se calcula en la consulta o en una vista`,
    tips: ["Calcula en consultas, vistas o columnas generadas.", "Excepción válida: “fotos” históricas, como el precio en pedido_items al momento de comprar.", "Si guardas un total por rendimiento, define cómo se mantiene al día."],
  },
  {
    id: "indices",
    cat: "rendimiento",
    icon: "bolt",
    title: "Índices donde se busca",
    short: "En FKs y en filtros frecuentes",
    why: "Sin índice, buscar los pedidos de un cliente obliga a leer toda la tabla. Muchos motores no indexan las FKs automáticamente. Pero cada índice cuesta al escribir: crea los que las consultas necesitan.",
    bad: `CREATE TABLE pedidos (
  id         INTEGER PRIMARY KEY,
  cliente_id INTEGER REFERENCES clientes(id),
  estado     VARCHAR(20),
  creado_en  TIMESTAMP
);
-- WHERE cliente_id = 7 → recorre todo`,
    good: `CREATE TABLE pedidos ( ... );
CREATE INDEX idx_pedidos_cliente ON pedidos (cliente_id);
CREATE INDEX idx_pedidos_estado_fecha
  ON pedidos (estado, creado_en);`,
    tips: ["Indexa las columnas FK (las usan los JOIN).", "Indexa lo que filtras u ordenas a menudo; los índices compuestos sirven de izquierda a derecha.", "UNIQUE y PRIMARY KEY ya crean su índice.", "No indexes todo: cada índice hace más lentos los INSERT y UPDATE."],
  },
  {
    id: "auditoria",
    cat: "mantenimiento",
    icon: "calendar",
    title: "Fechas de creación y cambio",
    short: "created_at, updated_at y borrado lógico",
    why: "Saber cuándo se creó o cambió algo es clave para depurar, auditar y ordenar. En datos importantes, en lugar de borrar se marca la fila (borrado lógico) para poder recuperarla.",
    bad: `CREATE TABLE facturas (
  id    INTEGER PRIMARY KEY,
  total DECIMAL(12,2)
);
-- ¿Cuándo se emitió? ¿Quién la anuló?`,
    good: `CREATE TABLE facturas (
  id         INTEGER PRIMARY KEY,
  total      DECIMAL(12,2) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP          -- NULL = vigente
);`,
    tips: ["created_at y updated_at en casi todas las tablas.", "Guarda los tiempos en UTC y conviértelos al mostrarlos.", "Borrado lógico (deleted_at) para datos que no deben perderse; recuerda filtrarlo en las consultas.", "Para un historial completo, usa una tabla de auditoría."],
  },
  {
    id: "catalogos",
    cat: "integridad",
    icon: "tag",
    title: "Catálogos en vez de texto libre",
    short: "Estados y tipos con valores controlados",
    why: "Si el estado es texto libre, aparecen “pagado”, “Pagado” y “pagao”, y los reportes salen mal. Limita los valores con CHECK/ENUM, o usa una tabla catálogo si los valores cambian o tienen datos propios.",
    bad: `CREATE TABLE pedidos (
  id     INTEGER PRIMARY KEY,
  estado VARCHAR(30)   -- cualquier texto
);`,
    good: `-- Pocos valores fijos:
estado VARCHAR(20) NOT NULL DEFAULT 'pendiente'
  CHECK (estado IN ('pendiente','pagado','enviado','cancelado'))

-- Valores que cambian o tienen datos propios:
CREATE TABLE estados_pedido (
  id     INTEGER PRIMARY KEY,
  nombre VARCHAR(30) NOT NULL UNIQUE,
  orden  SMALLINT NOT NULL
);`,
    tips: ["CHECK o ENUM: listas cortas que casi no cambian.", "Tabla catálogo: listas que administra el usuario, o con color, orden, traducciones…", "Nunca dejes que se escriban a mano en un campo de texto."],
  },
  {
    id: "seguridad",
    cat: "mantenimiento",
    icon: "lock",
    title: "Datos sensibles protegidos",
    short: "Contraseñas solo como hash",
    why: "Si alguien obtiene una copia de la base, no debe poder leer contraseñas ni datos críticos. Las contraseñas se guardan con un hash lento (bcrypt, argon2), nunca en texto ni cifrado reversible.",
    bad: `CREATE TABLE usuarios (
  id       INTEGER PRIMARY KEY,
  email    VARCHAR(120),
  password VARCHAR(50),       -- 'Hola123'
  tarjeta  VARCHAR(19)        -- número completo
);`,
    good: `CREATE TABLE usuarios (
  id            INTEGER PRIMARY KEY,
  email         VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,  -- bcrypt / argon2
  tarjeta_ult4  CHAR(4)                 -- el resto, en el procesador de pagos
);`,
    tips: ["Contraseñas: password_hash con bcrypt o argon2.", "No guardes datos de tarjetas; usa los tokens del procesador de pagos.", "Guarda solo los datos personales que de verdad necesitas.", "Da a cada aplicación un usuario de base con los permisos mínimos."],
  },
];

const CATS: { id: Cat; label: string }[] = [
  { id: "todas", label: "Todas" },
  { id: "nombres", label: "Nombres" },
  { id: "llaves", label: "Llaves" },
  { id: "tipos", label: "Tipos de datos" },
  { id: "integridad", label: "Integridad" },
  { id: "rendimiento", label: "Rendimiento" },
  { id: "mantenimiento", label: "Mantenimiento" },
];

const LEVEL = {
  error: { label: "Importante", many: "importantes", color: "var(--color-ctp-red)", icon: "x" as IconName },
  warn: { label: "Mejorable", many: "mejorables", color: "var(--color-ctp-yellow)", icon: "info" as IconName },
  info: { label: "Sugerencia", many: "sugerencias", color: "var(--color-ctp-blue)", icon: "sparkle" as IconName },
};

export function LessonPractices({ schema, dialect }: { schema: Schema; dialect: Dialect }) {
  const findings = useMemo(() => audit(schema, dialect), [schema, dialect]);
  const sc = score(findings);
  const [cat, setCat] = useState<Cat>("todas");
  const [open, setOpen] = useState<PracticeId>("nombres");
  const detailRef = useRef<HTMLDivElement>(null);
  const byPractice = useMemo(() => {
    const m = new Map<PracticeId, Finding[]>();
    for (const f of findings) m.set(f.practice, [...(m.get(f.practice) ?? []), f]);
    return m;
  }, [findings]);
  const list = PRACTICES.filter((p) => cat === "todas" || p.cat === cat);
  const current = PRACTICES.find((p) => p.id === open)!;

  const pick = (id: PracticeId, scroll = false) => {
    setOpen(id);
    const p = PRACTICES.find((x) => x.id === id)!;
    if (cat !== "todas" && p.cat !== cat) setCat("todas");
    if (scroll) requestAnimationFrame(() => detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  return (
    <div className="space-y-5">
      <p className="text-[13.5px] leading-relaxed text-ctp-subtext1">
        Un buen modelo no solo “funciona”: es fácil de entender, <b className="text-ctp-text">protege sus propios datos</b> y aguanta que la app crezca. Estas son las prácticas que más diferencia hacen. Abajo puedes ver cada una con un ejemplo <span className="font-semibold text-ctp-red">mal</span> y otro <span className="font-semibold text-ctp-green">bien</span>, y cómo sale tu modelo actual.
      </p>

      <ModelReview schema={schema} findings={findings} score={sc} onPick={(id) => pick(id, true)} />

      <Chips value={cat} onChange={setCat} options={CATS} />

      <div className="grid gap-2.5 @2xl:grid-cols-2">
        {list.map((p, i) => {
          const n = byPractice.get(p.id)?.length ?? 0;
          const on = open === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => pick(p.id, true)}
              className={`group flex animate-rise items-center gap-3 rounded-2xl border p-3 text-left transition ${on ? "border-accent bg-accent/8 shadow-sm" : "border-[var(--win-line)] hover:-translate-y-0.5 hover:bg-fg/[0.03] hover:shadow-md"}`}
              style={{ animationDelay: `${i * 35}ms` }}
            >
              <span className={`grid size-10 shrink-0 place-items-center rounded-xl transition ${on ? "bg-accent text-white" : "bg-fg/[0.06] text-ctp-overlay1 group-hover:text-accent"}`}>
                <Icon name={p.icon} className="size-4.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold">{p.title}</span>
                <span className="block truncate text-[11.5px] text-ctp-overlay1">{p.short}</span>
              </span>
              {n > 0 ? (
                <span className="shrink-0 rounded-full bg-ctp-yellow/15 px-2 py-0.5 text-[10.5px] font-bold text-ctp-yellow" title="Hallazgos en tu modelo">
                  {n} en tu modelo
                </span>
              ) : (
                schema.tables.length > 0 && <Icon name="check" className="size-4 shrink-0 text-ctp-green" />
              )}
            </button>
          );
        })}
      </div>

      <div ref={detailRef} className="scroll-mt-4">
        <PracticeDetail key={current.id} p={current} findings={byPractice.get(current.id) ?? []} />
      </div>
    </div>
  );
}

function ModelReview({ schema, findings, score: sc, onPick }: { schema: Schema; findings: Finding[]; score: number; onPick: (id: PracticeId) => void }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(sc));
    return () => cancelAnimationFrame(id);
  }, [sc]);
  if (!schema.tables.length)
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-dashed border-fg/15 p-4 text-[12.5px] text-ctp-overlay1">
        <Icon name="diagram" className="size-5 shrink-0" />
        Cuando tengas tablas en el diagrama, aquí verás una revisión automática de tu modelo con estas prácticas.
      </div>
    );
  const color = sc >= 85 ? "var(--color-ctp-green)" : sc >= 60 ? "var(--color-ctp-yellow)" : "var(--color-ctp-red)";
  const r = 30;
  const len = 2 * Math.PI * r;
  return (
    <div className="rounded-2xl border border-[var(--win-line)] bg-ctp-mantle p-4">
      <div className="flex items-center gap-4">
        <svg viewBox="0 0 76 76" className="size-20 shrink-0 -rotate-90">
          <circle cx={38} cy={38} r={r} fill="none" stroke="color-mix(in srgb, var(--color-fg) 10%, transparent)" strokeWidth={7} />
          <circle cx={38} cy={38} r={r} fill="none" stroke={color} strokeWidth={7} strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - shown / 100)} style={{ transition: "stroke-dashoffset 1.1s var(--ease-out-expo)" }} />
          <text x={38} y={38} transform="rotate(90 38 38)" textAnchor="middle" dominantBaseline="central" fontSize={19} fontWeight={700} fill="var(--color-ctp-text)">
            {sc}
          </text>
        </svg>
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold">Revisión de tu modelo</p>
          <p className="text-[12.5px] text-ctp-subtext1">
            {findings.length === 0
              ? "¡Muy bien! No encontré problemas comunes en tus tablas."
              : `${schema.tables.length} tablas revisadas · ${findings.length} ${findings.length === 1 ? "punto a mejorar" : "puntos a mejorar"}. Toca uno para ver la práctica.`}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-2 text-[11px]">
            {(["error", "warn", "info"] as const).map((l) => {
              const n = findings.filter((f) => f.level === l).length;
              return (
                n > 0 && (
                  <span key={l} className="inline-flex items-center gap-1 font-semibold" style={{ color: LEVEL[l].color }}>
                    <span className="size-2 rounded-full" style={{ background: LEVEL[l].color }} />
                    {n} {n === 1 ? LEVEL[l].label.toLowerCase() : LEVEL[l].many}
                  </span>
                )
              );
            })}
          </div>
        </div>
      </div>
      {findings.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {findings.slice(0, 8).map((f, i) => (
            <li key={i} className="animate-rise" style={{ animationDelay: `${i * 50}ms` }}>
              <button type="button" onClick={() => onPick(f.practice)} className="flex w-full items-start gap-2.5 rounded-xl bg-ctp-base px-3 py-2 text-left transition hover:bg-fg/[0.04]">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full" style={{ background: `color-mix(in srgb, ${LEVEL[f.level].color} 16%, transparent)`, color: LEVEL[f.level].color }}>
                  <Icon name={LEVEL[f.level].icon} className="size-3" />
                </span>
                <span className="min-w-0 flex-1 text-[12.5px] leading-snug">
                  {f.text}
                  <span className="mt-0.5 block truncate font-mono text-[11px] text-ctp-overlay1">{f.where.slice(0, 6).join(" · ")}{f.where.length > 6 ? ` +${f.where.length - 6}` : ""}</span>
                </span>
                <Icon name="chevron" className="mt-1 size-3.5 shrink-0 text-ctp-overlay0" />
              </button>
            </li>
          ))}
          {findings.length > 8 && <li className="px-3 text-[11.5px] text-ctp-overlay1">y {findings.length - 8} más en las tarjetas de abajo.</li>}
        </ul>
      )}
    </div>
  );
}

function PracticeDetail({ p, findings }: { p: Practice; findings: Finding[] }) {
  const [side, setSide] = useState<"bad" | "good">("bad");
  const [auto, setAuto] = useState(true);
  // Alterna sola entre "mal" y "bien" hasta que el usuario elige
  useEffect(() => {
    if (!auto) return;
    const id = setInterval(() => setSide((s) => (s === "bad" ? "good" : "bad")), 3800);
    return () => clearInterval(id);
  }, [auto]);
  const bad = side === "bad";

  return (
    <div className="animate-rise space-y-3 rounded-2xl border border-[var(--win-line)] bg-ctp-base p-4 @3xl:p-5">
      <div className="flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-2xl bg-accent/12 text-accent">
          <Icon name={p.icon} className="size-5" />
        </span>
        <div className="min-w-0">
          <h4 className="text-[16px] font-semibold tracking-tight">{p.title}</h4>
          <p className="text-[12px] text-ctp-overlay1">{CATS.find((c) => c.id === p.cat)?.label}</p>
        </div>
      </div>
      <p className="text-[13px] leading-relaxed text-ctp-subtext1">{p.why}</p>

      <div className="flex items-center gap-2">
        <div className="inline-flex rounded-xl bg-fg/[0.06] p-1">
          {(["bad", "good"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => (setAuto(false), setSide(s))}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition ${side === s ? (s === "bad" ? "bg-ctp-red text-white shadow-sm" : "bg-ctp-green text-white shadow-sm") : "text-ctp-subtext1 hover:text-ctp-text"}`}
            >
              <Icon name={s === "bad" ? "x" : "check"} className="size-3.5" />
              {s === "bad" ? "Así no" : "Así sí"}
            </button>
          ))}
        </div>
        {auto && <span className="text-[11px] text-ctp-overlay0">alternando solo…</span>}
      </div>

      <div className="relative">
        <div key={side} className="animate-fade rounded-2xl border-2 p-1 transition-colors duration-500" style={{ borderColor: bad ? "color-mix(in srgb, var(--color-ctp-red) 45%, transparent)" : "color-mix(in srgb, var(--color-ctp-green) 45%, transparent)" }}>
          <Sql code={bad ? p.bad : p.good} />
        </div>
        <span className={`absolute -top-2.5 right-4 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold text-white shadow ${bad ? "bg-ctp-red" : "bg-ctp-green"}`}>{bad ? "✗ PROBLEMA" : "✓ RECOMENDADO"}</span>
      </div>

      <ul className="grid gap-1.5 @2xl:grid-cols-2">
        {p.tips.map((t, i) => (
          <li key={t} className="flex animate-rise items-start gap-2 rounded-xl bg-fg/[0.035] px-3 py-2 text-[12.5px] leading-snug text-ctp-subtext1" style={{ animationDelay: `${i * 60}ms` }}>
            <Icon name="check" className="mt-0.5 size-3.5 shrink-0 text-ctp-green" />
            {t}
          </li>
        ))}
      </ul>

      {findings.length > 0 && (
        <div className="rounded-xl border border-ctp-yellow/30 bg-ctp-yellow/8 p-3">
          <p className="mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold text-ctp-text">
            <Icon name="diagram" className="size-3.5 text-ctp-yellow" />
            En tu modelo
          </p>
          {findings.map((f, i) => (
            <p key={i} className="text-[12px] leading-relaxed text-ctp-subtext1">
              {f.text} <span className="font-mono text-[11px] text-ctp-overlay1">{f.where.join(" · ")}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

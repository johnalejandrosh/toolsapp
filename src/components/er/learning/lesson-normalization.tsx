"use client";

import { useState } from "react";
import { Btn, C, Note, Sql, Stage, SvgTable, HH, CH, type Col, type Row, type Tone } from "./svg";

/** Lección: normalización paso a paso (0FN → 1FN → 2FN → 3FN). */

type T = { key: string; title: string; x: number; y: number; cols: Col[]; rows: (string | number)[][]; color: string };
type Arc = { table: string; from: number[]; to: number; tone: Tone };
type Step = {
  name: string;
  short: string;
  rule: string;
  problem: { title: string; text: string; tone: Tone };
  tables: T[];
  arcs: Arc[];
  cellTones?: Record<string, (Tone | undefined)[]>;
};

const DETALLE: T = {
  key: "detalle",
  title: "detalle_pedido",
  x: 500,
  y: 270,
  color: C.accent,
  cols: [
    { name: "pedido", w: 66, key: "pkfk" },
    { name: "producto", w: 90, key: "pkfk" },
    { name: "cantidad", w: 76 },
  ],
  rows: [
    [1, "Teclado", 1],
    [1, "Mouse", 2],
    [2, "Monitor", 1],
    [3, "Mouse", 1],
    [3, "Cable", 3],
  ],
};
const PRODUCTOS: T = {
  key: "productos",
  title: "productos",
  x: 500,
  y: 70,
  color: C.peach,
  cols: [
    { name: "producto", w: 90, key: "pk" },
    { name: "precio", w: 70 },
  ],
  rows: [
    ["Teclado", 90],
    ["Mouse", 25],
    ["Monitor", 400],
    ["Cable", 8],
  ],
};

const STEPS: Step[] = [
  {
    name: "Sin normalizar",
    short: "0FN",
    rule: "Todo en una planilla, como se anotaría en un cuaderno o en Excel.",
    problem: {
      title: "Problema: celdas con varios valores",
      text: "La columna productos guarda una lista dentro de una celda. No puedes buscar “quién compró Mouse”, ni sumar cantidades, ni validar precios sin partir texto a mano.",
      tone: "bad",
    },
    tables: [
      {
        key: "pedidos",
        title: "planilla_pedidos",
        x: 60,
        y: 70,
        color: C.muted,
        cols: [
          { name: "pedido", w: 66, key: "pk" },
          { name: "fecha", w: 62 },
          { name: "cliente", w: 64 },
          { name: "ciudad", w: 70 },
          { name: "productos", w: 250 },
        ],
        rows: [
          [1, "02-03", "Ana", "Bogotá", "Teclado $90 x1, Mouse $25 x2"],
          [2, "02-03", "Luis", "Lima", "Monitor $400 x1"],
          [3, "05-03", "Ana", "Bogotá", "Mouse $25 x1, Cable $8 x3"],
        ],
      },
    ],
    arcs: [],
    cellTones: { pedidos: [undefined, undefined, undefined, undefined, "bad"] },
  },
  {
    name: "Primera forma normal",
    short: "1FN",
    rule: "Cada celda guarda un solo valor (atómico) y no hay grupos repetidos. Cada fila se identifica por una llave: aquí (pedido, producto).",
    problem: {
      title: "Problema: dependencias parciales",
      text: "Las flechas muestran de qué depende cada dato. fecha, cliente y ciudad dependen solo de pedido; precio depende solo de producto. Solo cantidad necesita la llave completa. Por eso Ana y Bogotá se repiten en cada línea.",
      tone: "warn",
    },
    tables: [
      {
        key: "pedidos",
        title: "pedidos",
        x: 30,
        y: 150,
        color: C.blue,
        cols: [
          { name: "pedido", w: 64, key: "pk" },
          { name: "producto", w: 84, key: "pk" },
          { name: "fecha", w: 60 },
          { name: "cliente", w: 62 },
          { name: "ciudad", w: 70 },
          { name: "precio", w: 60 },
          { name: "cantidad", w: 74 },
        ],
        rows: [
          [1, "Teclado", "02-03", "Ana", "Bogotá", 90, 1],
          [1, "Mouse", "02-03", "Ana", "Bogotá", 25, 2],
          [2, "Monitor", "02-03", "Luis", "Lima", 400, 1],
          [3, "Mouse", "05-03", "Ana", "Bogotá", 25, 1],
          [3, "Cable", "05-03", "Ana", "Bogotá", 8, 3],
        ],
      },
    ],
    arcs: [
      { table: "pedidos", from: [0], to: 2, tone: "warn" },
      { table: "pedidos", from: [0], to: 3, tone: "warn" },
      { table: "pedidos", from: [0], to: 4, tone: "warn" },
      { table: "pedidos", from: [1], to: 5, tone: "peach" },
      { table: "pedidos", from: [0, 1], to: 6, tone: "good" },
    ],
  },
  {
    name: "Segunda forma normal",
    short: "2FN",
    rule: "Está en 1FN y cada columna que no es llave depende de la llave completa, no de una parte. Lo que dependía solo de pedido va a pedidos; lo que dependía solo de producto, a productos.",
    problem: {
      title: "Problema: dependencia transitiva",
      text: "En pedidos, ciudad no depende del pedido sino del cliente (pedido → cliente → ciudad). Si Ana se muda hay que cambiar todos sus pedidos, y si se borra su único pedido se pierde dónde vive.",
      tone: "warn",
    },
    tables: [
      {
        key: "pedidos",
        title: "pedidos",
        x: 20,
        y: 150,
        color: C.blue,
        cols: [
          { name: "pedido", w: 66, key: "pk" },
          { name: "fecha", w: 62 },
          { name: "cliente", w: 64 },
          { name: "ciudad", w: 70 },
        ],
        rows: [
          [1, "02-03", "Ana", "Bogotá"],
          [2, "02-03", "Luis", "Lima"],
          [3, "05-03", "Ana", "Bogotá"],
        ],
      },
      { ...PRODUCTOS, x: 330, y: 150 },
      { ...DETALLE, x: 520, y: 150 },
    ],
    arcs: [
      { table: "pedidos", from: [0], to: 1, tone: "good" },
      { table: "pedidos", from: [0], to: 2, tone: "good" },
      { table: "pedidos", from: [2], to: 3, tone: "bad" },
      { table: "productos", from: [0], to: 1, tone: "good" },
      { table: "detalle", from: [0, 1], to: 2, tone: "good" },
    ],
  },
  {
    name: "Tercera forma normal",
    short: "3FN",
    rule: "Está en 2FN y ninguna columna que no es llave depende de otra que tampoco lo es. El cliente pasa a su propia tabla y pedidos solo guarda su llave foránea.",
    problem: {
      title: "✓ Modelo normalizado",
      text: "Cada dato vive en un solo lugar: cambiar la ciudad de Ana es una fila, un producto nuevo se registra aunque nadie lo haya comprado y borrar un pedido no borra clientes ni precios. Regla para recordarlo: cada dato depende “de la llave, de toda la llave y nada más que de la llave”.",
      tone: "good",
    },
    tables: [
      {
        key: "clientes",
        title: "clientes",
        x: 20,
        y: 150,
        color: C.green,
        cols: [
          { name: "cliente_id", w: 82, key: "pk" },
          { name: "nombre", w: 66 },
          { name: "ciudad", w: 70 },
        ],
        rows: [
          [1, "Ana", "Bogotá"],
          [2, "Luis", "Lima"],
        ],
      },
      {
        key: "pedidos",
        title: "pedidos",
        x: 20,
        y: 250,
        color: C.blue,
        cols: [
          { name: "pedido", w: 66, key: "pk" },
          { name: "fecha", w: 62 },
          { name: "cliente_id", w: 90, key: "fk" },
        ],
        rows: [
          [1, "02-03", 1],
          [2, "02-03", 2],
          [3, "05-03", 1],
        ],
      },
      { ...PRODUCTOS, x: 290, y: 110 },
      { ...DETALLE, x: 500, y: 110 },
    ],
    arcs: [],
  },
];

const FINAL_SQL = `CREATE TABLE clientes (
  cliente_id INTEGER PRIMARY KEY,
  nombre     VARCHAR(80) NOT NULL,
  ciudad     VARCHAR(60)
);
CREATE TABLE productos (
  producto VARCHAR(60) PRIMARY KEY,
  precio   NUMERIC(10,2) NOT NULL
);
CREATE TABLE pedidos (
  pedido     INTEGER PRIMARY KEY,
  fecha      DATE NOT NULL,
  cliente_id INTEGER NOT NULL REFERENCES clientes(cliente_id)
);
CREATE TABLE detalle_pedido (
  pedido   INTEGER REFERENCES pedidos(pedido) ON DELETE CASCADE,
  producto VARCHAR(60) REFERENCES productos(producto),
  cantidad INTEGER NOT NULL CHECK (cantidad > 0),
  PRIMARY KEY (pedido, producto)
);`;

type Anomaly = "update" | "insert" | "delete" | null;
const ANOMALIES: { id: Exclude<Anomaly, null>; label: string; text: string }[] = [
  { id: "update", label: "Ana se muda", text: "Hay que cambiar “Bogotá” en 4 filas. Si se te pasa una, la base de datos dice dos cosas distintas sobre la misma persona (anomalía de actualización)." },
  { id: "insert", label: "Producto nuevo", text: "Quieres registrar un Parlante a $60, pero producto es parte de la llave junto con pedido: no puedes guardarlo hasta que alguien lo compre (anomalía de inserción)." },
  { id: "delete", label: "Borrar pedido 2", text: "Al borrar el único pedido de Luis también desaparece que vive en Lima y que el Monitor cuesta $400 (anomalía de borrado)." },
];

export function LessonNormalization({ onTry }: { onTry: (sql: string, name: string) => void }) {
  const [step, setStep] = useState(0);
  const [anomaly, setAnomaly] = useState<Anomaly>(null);
  const s = STEPS[step];

  const go = (n: number) => {
    setStep(Math.max(0, Math.min(STEPS.length - 1, n)));
    setAnomaly(null);
  };

  // Tonos de celdas: problema del paso + anomalía elegida
  const tonesFor = (t: T, row: (string | number)[]): (Tone | undefined)[] | undefined => {
    const base = s.cellTones?.[t.key];
    if (step === 1 && t.key === "pedidos" && anomaly) {
      if (anomaly === "update") return row.map((v, j) => (j === 4 && row[3] === "Ana" ? "bad" : undefined));
      if (anomaly === "delete" && row[0] === 2) return row.map((_, j) => (j === 3 || j === 4 || j === 5 ? "bad" : undefined));
    }
    return base;
  };

  const H = step === 3 ? 400 : step === 0 ? 220 : 350;

  return (
    <div className="space-y-4">
      <p className="text-[12.5px] leading-relaxed text-ctp-subtext1">
        <b className="text-ctp-text">Normalizar</b> es reorganizar las tablas para que cada dato se guarde una sola vez. Así se evitan contradicciones y se ahorra espacio. Sigue el ejemplo: una planilla de pedidos que
        se transforma, forma normal por forma normal.
      </p>

      {/* Línea de progreso */}
      <div className="flex items-center gap-1">
        {STEPS.map((x, i) => (
          <button key={x.short} type="button" onClick={() => go(i)} className="group flex flex-1 flex-col items-start gap-1 text-left">
            <span className={`h-1.5 w-full rounded-full transition-colors duration-500 ${i <= step ? "bg-accent" : "bg-fg/10"}`} />
            <span className={`text-[11px] font-semibold transition-colors ${i === step ? "text-accent" : "text-ctp-overlay1 group-hover:text-ctp-text"}`}>
              {x.short} · <span className="font-normal">{x.name}</span>
            </span>
          </button>
        ))}
      </div>

      <Note key={step} tone="hl" title={`${s.short} — ${s.name}`}>
        {s.rule}
      </Note>

      <Stage w={780} h={H} label={`Normalización: ${s.name}`}>
        {s.tables.map((t) => {
          const rows: Row[] = t.rows.map((r, i) => ({ id: `${t.key}-${i}-${r.join("|")}`, cells: r, cellTones: tonesFor(t, r) }));
          if (step === 1 && anomaly === "insert" && t.key === "pedidos") rows.push({ id: "nuevo", cells: ["¿?", "Parlante", "", "", "", 60, ""], tone: "bad", cellTones: ["bad"], shake: 1 });
          if (step === 1 && anomaly === "delete" && t.key === "pedidos") rows.forEach((r) => r.cells[0] === 2 && (r.tone = "bad"));
          return <SvgTable key={t.key} x={t.x} y={t.y} title={t.title} cols={t.cols} rows={rows} color={t.color} />;
        })}
        {s.arcs.map((a, i) => {
          const t = s.tables.find((x) => x.key === a.table)!;
          const cx = (j: number) => t.x + t.cols.slice(0, j).reduce((n, c) => n + c.w, 0) + t.cols[j].w / 2;
          const y0 = t.y - 4;
          const to = cx(a.to);
          // Las flechas que salen de la misma columna se escalonan para no encimarse
          const same = s.arcs.filter((x) => x.table === a.table && x.from.join() === a.from.join());
          const k = same.indexOf(a) - (same.length - 1) / 2;
          const from = (a.from.length > 1 ? (cx(a.from[0]) + cx(a.from[a.from.length - 1])) / 2 : cx(a.from[0])) + k * 9;
          const lift = 18 + Math.abs(to - from) * 0.26;
          const color = { good: C.green, warn: C.yellow, bad: C.red, peach: C.peach }[a.tone as "good"] ?? C.accent;
          return (
            <g key={`${step}-${i}`} className="lrn-in" style={{ animationDelay: `${i * 120}ms` }}>
              {a.from.length > 1 && <line x1={cx(a.from[0])} x2={cx(a.from[a.from.length - 1])} y1={y0} y2={y0} stroke={color} strokeWidth={2} />}
              <path d={`M${from} ${y0} C${from} ${y0 - lift} ${to} ${y0 - lift} ${to} ${y0 - 2}`} fill="none" stroke={color} strokeWidth={1.8} pathLength={1} className="lrn-draw" style={{ animationDelay: `${i * 120}ms` }} />
              <path d={`M${to - 4} ${y0 - 9} L${to} ${y0 - 2} L${to + 4} ${y0 - 9}`} fill="none" stroke={color} strokeWidth={1.8} />
            </g>
          );
        })}
        {step === 3 && (
          <g className="lrn-in">
            {/* Relaciones del modelo final */}
            <path d="M101 250 L101 216" stroke={C.green} strokeWidth={1.8} fill="none" pathLength={1} className="lrn-draw" />
            <text x={110} y={236} fontSize={10.5} fill={C.muted}>
              cliente_id ↗
            </text>
            <path d={`M238 ${250 + HH + CH + 13} C380 ${250 + HH + CH + 13} 420 ${110 + HH + CH + 13} 500 ${110 + HH + CH + 13}`} stroke={C.accent} strokeWidth={1.4} fill="none" strokeDasharray="4 4" className="er-flow" />
            <path d={`M450 ${110 + HH + CH + 13} C475 ${110 + HH + CH + 13} 470 ${110 + HH + CH + 39} 500 ${110 + HH + CH + 39}`} stroke={C.peach} strokeWidth={1.4} fill="none" strokeDasharray="4 4" className="er-flow" />
          </g>
        )}
        {s.arcs.length > 0 && (
          <text x={770} y={22} textAnchor="end" fontSize={10.5} fill={C.muted}>
            flecha = “determina a” (dependencia funcional)
          </text>
        )}
      </Stage>

      <Note key={`p${step}`} tone={s.problem.tone} title={s.problem.title}>
        {s.problem.text}
      </Note>

      {step === 1 && (
        <div className="space-y-2">
          <p className="text-[12px] font-semibold text-ctp-text">Provoca una anomalía en esta tabla:</p>
          <div className="flex flex-wrap gap-1.5">
            {ANOMALIES.map((a) => (
              <Btn key={a.id} onClick={() => setAnomaly((x) => (x === a.id ? null : a.id))} active={anomaly === a.id}>
                {a.label}
              </Btn>
            ))}
          </div>
          {anomaly && (
            <Note key={anomaly} tone="bad">
              {ANOMALIES.find((a) => a.id === anomaly)!.text}
            </Note>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Btn icon="back" onClick={() => go(step - 1)} disabled={step === 0}>
          Anterior
        </Btn>
        {step < STEPS.length - 1 ? (
          <Btn icon="sparkle" primary onClick={() => go(step + 1)}>
            Aplicar {STEPS[step + 1].short}
          </Btn>
        ) : (
          <Btn icon="diagram" primary onClick={() => onTry(FINAL_SQL, "Pedidos normalizados")}>
            Abrir este modelo en el diagrama
          </Btn>
        )}
        <span className="text-[11.5px] text-ctp-overlay1">Existen formas más estrictas (FNBC, 4FN, 5FN), pero 3FN es el objetivo habitual en la práctica.</span>
      </div>

      {step === 3 && <Sql code={FINAL_SQL} />}
    </div>
  );
}

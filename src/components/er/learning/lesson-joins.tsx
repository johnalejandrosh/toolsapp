"use client";

import { useMemo, useState } from "react";
import { Btn, C, Chips, Link, Note, rowY, Sql, Stage, SvgTable, tableWidth, useTicker, type Cell, type Col, type Row, type Tone } from "./svg";

/** Lección: JOINs con diagrama de Venn y ejecución paso a paso. */

type Join = "INNER" | "LEFT" | "RIGHT" | "FULL" | "ANTI";

const CLI: [number, string][] = [
  [1, "Ana"],
  [2, "Luis"],
  [3, "Marta"],
  [4, "Pedro"],
];
const PED: [number, number | null, string][] = [
  [101, 1, "$120"],
  [102, 3, "$45"],
  [103, 1, "$80"],
  [104, null, "$60"],
  [105, 2, "$300"],
];

const INFO: Record<Join, { label: string; venn: [boolean, boolean, boolean]; sql: string; text: string }> = {
  INNER: {
    label: "INNER JOIN",
    venn: [false, true, false],
    sql: "SELECT c.id, c.nombre, p.id, p.total\nFROM clientes c\nINNER JOIN pedidos p ON p.cliente_id = c.id;",
    text: "Solo las filas que tienen pareja en ambas tablas. Pedro (sin pedidos) y el pedido 104 (sin cliente) quedan fuera.",
  },
  LEFT: {
    label: "LEFT JOIN",
    venn: [true, true, false],
    sql: "SELECT c.id, c.nombre, p.id, p.total\nFROM clientes c\nLEFT JOIN pedidos p ON p.cliente_id = c.id;",
    text: "Todas las filas de la tabla izquierda (clientes), tengan o no pareja. Si no la tienen, las columnas de pedidos salen en NULL: Pedro aparece con NULL.",
  },
  RIGHT: {
    label: "RIGHT JOIN",
    venn: [false, true, true],
    sql: "SELECT c.id, c.nombre, p.id, p.total\nFROM clientes c\nRIGHT JOIN pedidos p ON p.cliente_id = c.id;",
    text: "Lo mismo pero conservando todo lo de la derecha (pedidos). El pedido 104 aparece con el cliente en NULL. En la práctica casi siempre se escribe como LEFT JOIN invirtiendo las tablas.",
  },
  FULL: {
    label: "FULL JOIN",
    venn: [true, true, true],
    sql: "SELECT c.id, c.nombre, p.id, p.total\nFROM clientes c\nFULL OUTER JOIN pedidos p ON p.cliente_id = c.id;",
    text: "Todo de ambos lados: las parejas, los clientes sin pedidos y los pedidos sin cliente. MySQL no lo tiene; se simula con LEFT JOIN UNION RIGHT JOIN.",
  },
  ANTI: {
    label: "Sin pareja",
    venn: [true, false, false],
    sql: "SELECT c.id, c.nombre\nFROM clientes c\nLEFT JOIN pedidos p ON p.cliente_id = c.id\nWHERE p.id IS NULL;   -- clientes que nunca compraron",
    text: "Un LEFT JOIN filtrado con WHERE … IS NULL deja solo los clientes que no tienen ningún pedido. Muy útil para encontrar huérfanos o inactivos.",
  },
};

type Ev =
  | { k: "match"; i: number; j: number }
  | { k: "noLeft"; i: number }
  | { k: "noRight"; j: number };

function events(join: Join): Ev[] {
  const out: Ev[] = [];
  CLI.forEach((c, i) => {
    const js = PED.map((p, j) => (p[1] === c[0] ? j : -1)).filter((j) => j >= 0);
    if (!js.length) out.push({ k: "noLeft", i });
    else js.forEach((j) => out.push({ k: "match", i, j }));
  });
  if (join === "RIGHT" || join === "FULL") PED.forEach((p, j) => !CLI.some((c) => c[0] === p[1]) && out.push({ k: "noRight", j }));
  return out;
}

/** Fila del resultado que produce un evento (o null si se descarta). */
function output(join: Join, e: Ev): { cells: Cell[]; tone: Tone } | null {
  if (e.k === "match") return join === "ANTI" ? null : { cells: [CLI[e.i][0], CLI[e.i][1], PED[e.j][0], PED[e.j][2]], tone: "hl" };
  if (e.k === "noLeft") return join === "LEFT" || join === "FULL" || join === "ANTI" ? { cells: [CLI[e.i][0], CLI[e.i][1], null, null], tone: "blue" } : null;
  return { cells: [null, null, PED[e.j][0], PED[e.j][2]], tone: "peach" };
}

function caption(join: Join, e: Ev | undefined) {
  if (!e) return "Pulsa Reproducir o Paso para ejecutar la consulta";
  if (e.k === "match") return join === "ANTI" ? `${CLI[e.i][1]} tiene el pedido ${PED[e.j][0]} → se descarta (sí tiene pareja)` : `${CLI[e.i][1]} ↔ pedido ${PED[e.j][0]}: cliente_id = ${CLI[e.i][0]} coincide → al resultado`;
  if (e.k === "noLeft") return join === "INNER" || join === "RIGHT" ? `${CLI[e.i][1]} no tiene pedidos → se descarta` : `${CLI[e.i][1]} no tiene pedidos → entra con NULL en pedidos`;
  return `El pedido ${PED[e.j][0]} no tiene cliente → entra con NULL en clientes`;
}

const SPEEDS = [
  { id: "slow", label: "Lento", ms: 1600 },
  { id: "normal", label: "Normal", ms: 950 },
  { id: "fast", label: "Rápido", ms: 450 },
] as const;
type Speed = (typeof SPEEDS)[number]["id"];

const CLI_COLS: Col[] = [
  { name: "id", w: 40, key: "pk" },
  { name: "nombre", w: 76 },
];
const PED_COLS: Col[] = [
  { name: "id", w: 50, key: "pk" },
  { name: "cliente_id", w: 86, key: "fk" },
  { name: "total", w: 62 },
];
const RES_COLS: Col[] = [
  { name: "c.id", w: 50 },
  { name: "c.nombre", w: 80 },
  { name: "p.id", w: 54 },
  { name: "p.total", w: 64 },
];

export function LessonJoins() {
  const [join, setJoin] = useState<Join>("LEFT");
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<Speed>("normal");
  const evs = useMemo(() => events(join), [join]);
  const ms = SPEEDS.find((s) => s.id === speed)!.ms;
  const [step, setStep] = useTicker(playing, ms, evs.length, () => setPlaying(false));
  const info = INFO[join];

  const choose = (j: Join) => {
    setJoin(j);
    setStep(0);
    setPlaying(true);
  };

  const cur = step > 0 ? evs[step - 1] : undefined;
  const results: Row[] = [];
  evs.slice(0, step).forEach((e, n) => {
    const o = output(join, e);
    if (o) results.push({ id: `${join}-${n}`, cells: o.cells, tone: o.tone });
  });
  const done = step >= evs.length;

  const cx = 30;
  const px = 230;
  const rx = 500;
  const top = 116;
  const H = top + 52 + Math.max(PED.length, 6) * 26 + 40;

  const leftRows: Row[] = CLI.map((c, i) => ({ id: `c${c[0]}`, cells: c, tone: cur && cur.k !== "noRight" && cur.i === i ? (cur.k === "match" ? "hl" : "blue") : undefined }));
  const rightRows: Row[] = PED.map((p, j) => ({ id: `p${p[0]}`, cells: p, tone: cur && cur.k !== "noLeft" && cur.j === j ? (cur.k === "match" ? "hl" : "peach") : undefined }));

  // Venn
  const vy = 54;
  const va = 300;
  const vb = 356;
  const r = 38;
  const fill = (on: boolean) => ({ fill: C.accent, fillOpacity: on ? 0.55 : 0.04, transition: "fill-opacity .5s" });

  return (
    <div className="space-y-4">
      <p className="text-[12.5px] leading-relaxed text-ctp-subtext1">
        Un <b className="text-ctp-text">JOIN</b> combina filas de dos tablas usando una condición, normalmente <code className="text-accent">llave foránea = llave primaria</code>. Elige un tipo y mira cómo la base de
        datos recorre cada cliente, busca sus pedidos y arma el resultado fila por fila.
      </p>
      <Chips value={join} onChange={choose} options={(Object.keys(INFO) as Join[]).map((id) => ({ id, label: INFO[id].label }))} />

      <Stage w={780} h={H} label={`Ejecución de ${info.label}`}>
        <defs>
          <clipPath id="lrn-ca">
            <circle cx={va} cy={vy} r={r} />
          </clipPath>
          <mask id="lrn-mb">
            <rect width={780} height={120} fill="#fff" />
            <circle cx={vb} cy={vy} r={r} fill="#000" />
          </mask>
          <mask id="lrn-ma">
            <rect width={780} height={120} fill="#fff" />
            <circle cx={va} cy={vy} r={r} fill="#000" />
          </mask>
        </defs>
        {/* Diagrama de Venn */}
        <circle cx={va} cy={vy} r={r} mask="url(#lrn-mb)" style={fill(info.venn[0])} />
        <circle cx={vb} cy={vy} r={r} clipPath="url(#lrn-ca)" style={fill(info.venn[1])} />
        <circle cx={vb} cy={vy} r={r} mask="url(#lrn-ma)" style={fill(info.venn[2])} />
        <circle cx={va} cy={vy} r={r} fill="none" stroke={C.blue} strokeWidth={1.6} />
        <circle cx={vb} cy={vy} r={r} fill="none" stroke={C.peach} strokeWidth={1.6} />
        <text x={va - 60} y={vy + 4} textAnchor="end" fontSize={11.5} fill={C.blue} fontWeight={600}>
          clientes
        </text>
        <text x={vb + 60} y={vy + 4} fontSize={11.5} fill={C.peach} fontWeight={600}>
          pedidos
        </text>
        <text x={(va + vb) / 2} y={vy + r + 16} textAnchor="middle" fontSize={11} fill={C.muted}>
          {info.label}
        </text>

        <SvgTable x={cx} y={top} title="clientes" cols={CLI_COLS} rows={leftRows} color={C.blue} />
        <SvgTable x={px} y={top} title="pedidos" cols={PED_COLS} rows={rightRows} color={C.peach} />
        {PED.map((p, j) => {
          const i = CLI.findIndex((c) => c[0] === p[1]);
          if (i < 0) return null;
          const on = cur?.k === "match" && cur.i === i && cur.j === j;
          return <Link key={`${join}-${j}-${on}`} a={{ x: px, y: rowY(top, j) }} b={{ x: cx + tableWidth(CLI_COLS), y: rowY(top, i) }} active={on} faint={!on} />;
        })}
        <SvgTable x={rx} y={top} title="resultado" badge={`${results.length} fila${results.length === 1 ? "" : "s"}`} cols={RES_COLS} rows={results} color={C.accent} />
        {cur && cur.k !== "noLeft" && output(join, cur) && results.length > 0 && (
          <Link key={`out-${step}`} a={{ x: px + tableWidth(PED_COLS), y: rowY(top, cur.j) }} b={{ x: rx, y: rowY(top, results.length - 1) }} color={C.green} active />
        )}
        <text x={390} y={H - 12} textAnchor="middle" fontSize={12.5} fontWeight={600} fill={done && step ? C.green : C.accent}>
          {done && step ? `✓ Terminado: ${results.length} filas en el resultado` : caption(join, cur)}
        </text>
      </Stage>

      <div className="flex flex-wrap items-center gap-1.5">
        <Btn primary onClick={() => (done ? (setStep(0), setPlaying(true)) : setPlaying((p) => !p))}>
          {playing ? "❚❚ Pausar" : done ? "↻ Repetir" : "▶ Reproducir"}
        </Btn>
        <Btn onClick={() => (setPlaying(false), setStep((s) => Math.min(evs.length, s + 1)))} disabled={done}>
          Paso ›
        </Btn>
        <Btn icon="reset" onClick={() => (setPlaying(false), setStep(0))} title="Reiniciar" />
        <span className="ml-2 text-[11.5px] text-ctp-overlay1">Velocidad</span>
        <Chips value={speed} onChange={setSpeed} options={SPEEDS.map((s) => ({ id: s.id, label: s.label }))} />
      </div>

      <div className="grid gap-3 @3xl:grid-cols-2">
        <Note title={info.label}>{info.text}</Note>
        <Sql code={info.sql} />
      </div>
      <div className="flex flex-wrap gap-3 text-[11.5px] text-ctp-overlay1">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: C.accent }} /> con pareja
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: C.blue }} /> solo izquierda (NULL a la derecha)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: C.peach }} /> solo derecha (NULL a la izquierda)
        </span>
      </div>
    </div>
  );
}

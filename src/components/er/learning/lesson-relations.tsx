"use client";

import { useEffect, useState } from "react";
import { Btn, C, Chips, CrowEnd, Link, Note, rowY, Sql, Stage, SvgTable, tableWidth, type Col, type Row } from "./svg";

/** Lección 2: tipos de relaciones con recorrido animado y notación pata de gallo. */

type Kind = "1:1" | "1:N" | "N:M" | "rec";

type Ex = {
  title: string;
  left: { name: string; cols: Col[]; rows: (string | number | null)[][] };
  right?: { name: string; cols: Col[]; rows: (string | number | null)[][]; fk: number };
  mid?: { name: string; cols: Col[]; rows: (string | number)[][] };
  ends: [string, "one" | "zeroOne" | "many" | "zeroMany" | "oneMany", string, "one" | "zeroOne" | "many" | "zeroMany" | "oneMany"];
  read: [string, string];
  explain: string;
  sql: string;
  label: (leftRow: (string | number | null)[], n: number) => string;
};

const EX: Record<Kind, Ex> = {
  "1:1": {
    title: "Uno a uno",
    left: { name: "personas", cols: [{ name: "id", w: 46, key: "pk" }, { name: "nombre", w: 104 }], rows: [[1, "Ana"], [2, "Luis"], [3, "Marta"]] },
    right: {
      name: "pasaportes",
      cols: [{ name: "id", w: 46, key: "pk" }, { name: "numero", w: 96 }, { name: "persona_id", w: 96, key: "fk" }],
      rows: [[7, "AX-551", 1], [8, "BK-208", 3]],
      fk: 2,
    },
    ends: ["personas", "one", "pasaportes", "zeroOne"],
    read: ["Cada persona tiene como máximo un pasaporte", "Cada pasaporte pertenece a exactamente una persona"],
    explain: "A cada fila de un lado le corresponde como mucho una del otro. Se implementa con una llave foránea marcada UNIQUE: así ninguna persona puede aparecer en dos pasaportes. Se usa para separar datos opcionales o sensibles.",
    sql: `CREATE TABLE pasaportes (
  id         INTEGER PRIMARY KEY,
  numero     VARCHAR(20) NOT NULL,
  persona_id INTEGER NOT NULL UNIQUE  -- UNIQUE la vuelve 1:1
             REFERENCES personas(id)
);`,
    label: (r, n) => `${r[1]} tiene ${n ? "1 pasaporte" : "0 pasaportes (es opcional)"}`,
  },
  "1:N": {
    title: "Uno a muchos",
    left: { name: "autores", cols: [{ name: "id", w: 46, key: "pk" }, { name: "nombre", w: 110 }], rows: [[1, "Borges"], [2, "Allende"], [3, "Rulfo"]] },
    right: {
      name: "libros",
      cols: [{ name: "id", w: 46, key: "pk" }, { name: "titulo", w: 120 }, { name: "autor_id", w: 82, key: "fk" }],
      rows: [[10, "Ficciones", 1], [11, "La casa…", 2], [12, "El Aleph", 1], [13, "Pedro Páramo", 3], [14, "Eva Luna", 2], [15, "El hacedor", 1]],
      fk: 2,
    },
    ends: ["autores", "one", "libros", "zeroMany"],
    read: ["Cada autor escribe cero o muchos libros", "Cada libro tiene exactamente un autor"],
    explain: "La relación más común. La llave foránea siempre va en el lado “muchos” (libros.autor_id), nunca al revés: un autor no podría guardar una lista de libros en una sola columna.",
    sql: `CREATE TABLE libros (
  id       INTEGER PRIMARY KEY,
  titulo   VARCHAR(120) NOT NULL,
  autor_id INTEGER NOT NULL REFERENCES autores(id)  -- FK en el lado "muchos"
);`,
    label: (r, n) => `${r[1]} escribió ${n} libro${n === 1 ? "" : "s"}`,
  },
  "N:M": {
    title: "Muchos a muchos",
    left: { name: "estudiantes", cols: [{ name: "id", w: 46, key: "pk" }, { name: "nombre", w: 96 }], rows: [[1, "Ana"], [2, "Luis"], [3, "Marta"]] },
    right: { name: "cursos", cols: [{ name: "id", w: 46, key: "pk" }, { name: "nombre", w: 104 }], rows: [[10, "SQL"], [20, "Python"], [30, "Redes"]], fk: -1 },
    mid: {
      name: "matriculas",
      cols: [{ name: "estudiante_id", w: 128, key: "pkfk" }, { name: "curso_id", w: 100, key: "pkfk" }],
      rows: [[1, 10], [1, 20], [2, 10], [3, 20], [3, 30], [2, 30]],
    },
    ends: ["estudiantes", "one", "matriculas", "zeroMany"],
    read: ["Un estudiante toma muchos cursos", "Un curso tiene muchos estudiantes"],
    explain: "Ningún lado puede guardar la llave foránea porque ambos tendrían una lista. La solución es una tabla intermedia (o de unión) con una FK hacia cada lado; su llave primaria es la combinación de ambas. Así la relación N:M se convierte en dos 1:N.",
    sql: `CREATE TABLE matriculas (
  estudiante_id INTEGER REFERENCES estudiantes(id),
  curso_id      INTEGER REFERENCES cursos(id),
  PRIMARY KEY (estudiante_id, curso_id)   -- no se repite la pareja
);`,
    label: (r, n) => `${r[1]} está en ${n} curso${n === 1 ? "" : "s"}`,
  },
  rec: {
    title: "Recursiva",
    left: {
      name: "empleados",
      cols: [{ name: "id", w: 46, key: "pk" }, { name: "nombre", w: 96 }, { name: "jefe_id", w: 76, key: "fk" }],
      rows: [[1, "Sofía", null], [2, "Andrés", 1], [3, "Lucía", 1], [4, "Tomás", 2], [5, "Elena", 2]],
    },
    ends: ["empleados", "zeroOne", "empleados", "zeroMany"],
    read: ["Un jefe dirige a cero o muchos empleados", "Cada empleado tiene cero o un jefe"],
    explain: "Una tabla que se relaciona consigo misma: la llave foránea apunta a su propia llave primaria. Sirve para jerarquías: organigramas, categorías y subcategorías, comentarios con respuestas. La raíz (la directora) tiene jefe_id NULL.",
    sql: `CREATE TABLE empleados (
  id      INTEGER PRIMARY KEY,
  nombre  VARCHAR(80) NOT NULL,
  jefe_id INTEGER REFERENCES empleados(id)  -- apunta a la misma tabla
);`,
    label: (r, n) => `${r[1]} dirige a ${n} persona${n === 1 ? "" : "s"}${r[2] === null ? " (no tiene jefe)" : ""}`,
  },
};

const KINDS: { id: Kind; label: string }[] = [
  { id: "1:1", label: "1 : 1" },
  { id: "1:N", label: "1 : N" },
  { id: "N:M", label: "N : M" },
  { id: "rec", label: "Recursiva" },
];

export function LessonRelations() {
  const [kind, setKind] = useState<Kind>("1:N");
  const [playing, setPlaying] = useState(true);
  const [tick, setTick] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const [junction, setJunction] = useState(true);
  const ex = EX[kind];

  useEffect(() => {
    if (!playing || hover !== null) return;
    const id = setInterval(() => setTick((t) => t + 1), 1800);
    return () => clearInterval(id);
  }, [playing, hover]);

  const n = ex.left.rows.length;
  const active = hover ?? tick % n;
  const activeId = ex.left.rows[active][0];

  // ── Geometría
  const W = 780;
  const top = 108;
  const lx = 30;
  const lw = tableWidth(ex.left.cols);
  const showMid = kind === "N:M" && junction;
  const mx = 300;
  const rx = kind === "N:M" ? 560 : 470;
  const maxRows = Math.max(n, ex.right?.rows.length ?? 0, ex.mid?.rows.length ?? 0);
  const H = top + 52 + maxRows * 26 + 24;

  const links: { key: string; a: { x: number; y: number }; b: { x: number; y: number }; on: boolean; loop?: number; color?: string; dash?: boolean }[] = [];
  const hotRight = new Set<number>();
  const hotMid = new Set<number>();
  let count = 0;

  if (kind === "rec") {
    ex.left.rows.forEach((r, i) => {
      const b = ex.left.rows.findIndex((x) => x[0] === r[2]);
      if (b < 0) return;
      const on = r[2] === activeId;
      if (on) count++;
      links.push({ key: `r${i}`, a: { x: lx + lw, y: rowY(top, i) }, b: { x: lx + lw, y: rowY(top, b) }, on, loop: 60 + Math.abs(i - b) * 26 });
    });
  } else if (kind === "N:M") {
    ex.mid!.rows.forEach((m, j) => {
      const si = ex.left.rows.findIndex((x) => x[0] === m[0]);
      const ci = ex.right!.rows.findIndex((x) => x[0] === m[1]);
      const on = m[0] === activeId;
      if (on) {
        count++;
        hotRight.add(ci);
        hotMid.add(j);
      }
      if (showMid) {
        const mw = tableWidth(ex.mid!.cols);
        links.push({ key: `a${j}`, a: { x: lx + lw, y: rowY(top, si) }, b: { x: mx, y: rowY(top, j) }, on });
        links.push({ key: `b${j}`, a: { x: mx + mw, y: rowY(top, j) }, b: { x: rx, y: rowY(top, ci) }, on, color: C.teal });
      } else links.push({ key: `d${j}`, a: { x: lx + lw, y: rowY(top, si) }, b: { x: rx, y: rowY(top, ci) }, on, color: C.red, dash: true });
    });
  } else {
    const r = ex.right!;
    r.rows.forEach((row, j) => {
      const li = ex.left.rows.findIndex((x) => x[0] === row[r.fk]);
      const on = row[r.fk] === activeId;
      if (on) {
        count++;
        hotRight.add(j);
      }
      links.push({ key: `l${j}`, a: { x: rx, y: rowY(top, j) }, b: { x: lx + lw, y: rowY(top, li) }, on });
    });
  }

  const leftRows: Row[] = ex.left.rows.map((c, i) => ({
    id: `${kind}-l${c[0]}`,
    cells: c,
    tone: i === active ? "hl" : kind === "rec" && c[2] === activeId ? "teal" : undefined,
  }));
  const rightRows: Row[] | null = ex.right ? ex.right.rows.map((c, j) => ({ id: `${kind}-r${c[0]}`, cells: c, tone: hotRight.has(j) ? "teal" : undefined })) : null;
  const midRows: Row[] | null = ex.mid ? ex.mid.rows.map((c, j) => ({ id: `${kind}-m${j}`, cells: c, tone: hotMid.has(j) ? "hl" : undefined })) : null;

  // Notación: dos cajas unidas con sus extremos
  const nb = { ax: 150, bx: 560, y: 38, w: 150 };
  const ends = kind === "N:M" && !junction ? (["estudiantes", "many", "cursos", "many"] as const) : ex.ends;

  return (
    <div className="space-y-4">
      <p className="text-[12.5px] leading-relaxed text-ctp-subtext1">
        La <b className="text-ctp-text">cardinalidad</b> dice cuántas filas de una tabla pueden relacionarse con cuántas de la otra. Elige un tipo: el recorrido resalta cada fila y sus relaciones.{" "}
        <b className="text-ctp-text">Pasa el mouse</b> sobre una fila de la izquierda para explorarla tú.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Chips
          value={kind}
          onChange={(k) => {
            setKind(k);
            setTick(0);
            setHover(null);
          }}
          options={KINDS}
        />
        <span className="flex-1" />
        {kind === "N:M" && (
          <Btn icon="table" onClick={() => setJunction((v) => !v)} active={junction}>
            Tabla intermedia
          </Btn>
        )}
        <Btn onClick={() => setPlaying((p) => !p)}>
          {playing ? "❚❚ Pausar" : "▶ Reproducir"}
        </Btn>
      </div>

      <Stage w={W} h={H} label={`Relación ${ex.title}`}>
        {/* Notación pata de gallo */}
        <g>
          <rect x={nb.ax - nb.w / 2} y={nb.y - 17} width={nb.w} height={34} rx={9} fill={C.card} stroke={C.line} />
          <text x={nb.ax} y={nb.y + 4.5} textAnchor="middle" fontSize={12.5} fontWeight={600} fill={C.text}>
            {ends[0]}
          </text>
          <rect x={nb.bx - nb.w / 2} y={nb.y - 17} width={nb.w} height={34} rx={9} fill={C.card} stroke={C.line} />
          <text x={nb.bx} y={nb.y + 4.5} textAnchor="middle" fontSize={12.5} fontWeight={600} fill={C.text}>
            {ends[2]}
          </text>
          <line x1={nb.ax + nb.w / 2} x2={nb.bx - nb.w / 2} y1={nb.y} y2={nb.y} stroke={C.text} strokeWidth={1.6} />
          <CrowEnd x={nb.ax + nb.w / 2} y={nb.y} dir={-1} kind={ends[1]} />
          <CrowEnd x={nb.bx - nb.w / 2} y={nb.y} dir={1} kind={ends[3]} />
          <text x={(nb.ax + nb.bx) / 2} y={nb.y - 8} textAnchor="middle" fontSize={11} fill={C.accent} fontWeight={600}>
            {kind === "rec" ? "se relaciona consigo misma" : kind === "N:M" ? (junction ? "N : M = dos relaciones 1 : N" : "N : M (no se puede guardar así)") : ex.title.toLowerCase()}
          </text>
          <text x={(nb.ax + nb.bx) / 2} y={nb.y + 34} textAnchor="middle" fontSize={11} fill={C.muted}>
            {ex.read[0]} · {ex.read[1]}
          </text>
        </g>
        <line x1={20} x2={W - 20} y1={88} y2={88} stroke={C.line} strokeDasharray="3 4" />

        {links.map((l) => (
          <Link key={kind + l.key} a={l.a} b={l.b} active={l.on} faint={!l.on} loop={l.loop} color={l.color} dash={l.dash} />
        ))}
        <SvgTable x={lx} y={top} title={ex.left.name} cols={ex.left.cols} rows={leftRows} onHover={setHover} color={C.blue} badge="pasa el mouse" />
        {ex.mid && midRows && <SvgTable x={mx} y={showMid ? top : top + 30} opacity={showMid ? 1 : 0} title={ex.mid.name} cols={ex.mid.cols} rows={midRows} color={C.accent} badge="tabla intermedia" />}
        {ex.right && rightRows && <SvgTable x={rx} y={top} title={ex.right.name} cols={ex.right.cols} rows={rightRows} color={C.teal} />}
        <text x={W / 2} y={H - 8} textAnchor="middle" fontSize={12.5} fontWeight={600} fill={C.accent}>
          {ex.label(ex.left.rows[active], count)}
        </text>
      </Stage>

      {kind === "N:M" && !junction && (
        <Note tone="bad" title="Sin tabla intermedia no hay dónde guardar la relación">
          Para guardar los cursos de Ana tendrías que poner una lista en una sola celda (“10, 20”) o crear columnas curso1, curso2… Ambas opciones rompen la primera forma normal. Activa la tabla intermedia.
        </Note>
      )}
      <Note title={ex.title}>{ex.explain}</Note>
      <Sql code={ex.sql} />
    </div>
  );
}

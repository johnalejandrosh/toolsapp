"use client";

import { Fragment, useState } from "react";
import { Btn, C, CrowEnd, linkPath, Note, Stage, useTicker } from "./svg";

/** Lección: el proceso de diseño, de un texto de requisitos a un modelo. */

type Mark = "ent" | "rel" | "attr";
const TEXT: (string | [string, Mark])[] = [
  "La biblioteca registra a sus ",
  ["socios", "ent"],
  ". Cada socio puede ",
  ["pedir", "rel"],
  " varios ",
  ["préstamos", "ent"],
  ". Cada préstamo ",
  ["es de", "rel"],
  " un ",
  ["libro", "ent"],
  ", y cada libro fue ",
  ["escrito por", "rel"],
  " un ",
  ["autor", "ent"],
  ". Queremos saber la ",
  ["fecha del préstamo", "attr"],
  " y ",
  ["cuándo se devolvió", "attr"],
  ".",
];

type Ent = { key: string; x: number; y: number; color: string; cols: { name: string; type: string; tag?: "PK" | "FK" | "UQ" | "NULL" }[] };
const ENTS: Ent[] = [
  {
    key: "socios",
    x: 20,
    y: 40,
    color: C.blue,
    cols: [
      { name: "id", type: "integer", tag: "PK" },
      { name: "nombre", type: "varchar" },
      { name: "email", type: "varchar", tag: "UQ" },
      { name: "telefono", type: "varchar" },
    ],
  },
  {
    key: "prestamos",
    x: 280,
    y: 40,
    color: C.accent,
    cols: [
      { name: "id", type: "integer", tag: "PK" },
      { name: "socio_id", type: "integer", tag: "FK" },
      { name: "libro_id", type: "integer", tag: "FK" },
      { name: "fecha_prestamo", type: "date" },
      { name: "fecha_devolucion", type: "date", tag: "NULL" },
    ],
  },
  {
    key: "libros",
    x: 540,
    y: 40,
    color: C.teal,
    cols: [
      { name: "id", type: "integer", tag: "PK" },
      { name: "titulo", type: "varchar" },
      { name: "isbn", type: "varchar", tag: "UQ" },
      { name: "autor_id", type: "integer", tag: "FK" },
    ],
  },
  {
    key: "autores",
    x: 540,
    y: 230,
    color: C.peach,
    cols: [
      { name: "id", type: "integer", tag: "PK" },
      { name: "nombre", type: "varchar" },
      { name: "pais", type: "varchar" },
    ],
  },
];
const EW = 214;
const EH = 30;
const LH = 22;
const ly = (e: Ent, i: number) => e.y + EH + i * LH + LH / 2;

const STEPS = [
  { title: "1. Lee los requisitos", text: "Todo diseño empieza por entender el negocio: qué cosas existen, qué hacen y qué datos hay que guardar. Escríbelo en frases simples." },
  { title: "2. Marca sustantivos, verbos y datos", text: "Los sustantivos importantes suelen ser entidades (tablas). Los verbos que las unen son relaciones. Los detalles que se quieren saber son atributos (columnas)." },
  { title: "3. Las entidades se vuelven tablas", text: "Una tabla por entidad, con nombre en plural y snake_case. Cada una representa un solo tipo de cosa." },
  { title: "4. Agrega columnas y llaves", text: "Cada tabla lleva una llave primaria (PK). Agrega los atributos con su tipo, marca lo único (UQ) y lo que puede quedar vacío (NULL): la devolución no existe hasta que el libro vuelve." },
  { title: "5. Une las tablas con relaciones", text: "Cada verbo se vuelve una llave foránea en el lado “muchos”: un socio pide muchos préstamos (prestamos.socio_id), un libro aparece en muchos préstamos y un autor escribe muchos libros." },
  { title: "6. Revisa y normaliza", text: "Comprueba que cada dato se guarde una sola vez (normalización), que los tipos sean correctos y que las reglas del negocio estén como restricciones. ¡Listo para crear la base de datos!" },
];

const SQL = `CREATE TABLE socios (
  id       INTEGER PRIMARY KEY,
  nombre   VARCHAR(80) NOT NULL,
  email    VARCHAR(120) NOT NULL UNIQUE,
  telefono VARCHAR(20)
);
CREATE TABLE autores (
  id     INTEGER PRIMARY KEY,
  nombre VARCHAR(80) NOT NULL,
  pais   VARCHAR(60)
);
CREATE TABLE libros (
  id       INTEGER PRIMARY KEY,
  titulo   VARCHAR(160) NOT NULL,
  isbn     VARCHAR(20) UNIQUE,
  autor_id INTEGER NOT NULL REFERENCES autores(id)
);
CREATE TABLE prestamos (
  id               INTEGER PRIMARY KEY,
  socio_id         INTEGER NOT NULL REFERENCES socios(id),
  libro_id         INTEGER NOT NULL REFERENCES libros(id),
  fecha_prestamo   DATE NOT NULL,
  fecha_devolucion DATE
);`;

const MARK: Record<Mark, { color: string; label: string }> = {
  ent: { color: C.accent, label: "entidad → tabla" },
  rel: { color: C.teal, label: "relación → llave foránea" },
  attr: { color: C.peach, label: "atributo → columna" },
};

export function LessonDesign({ onTry }: { onTry: (sql: string, name: string) => void }) {
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useTicker(playing, 2600, STEPS.length - 1, () => setPlaying(false));
  const s = STEPS[step];
  const tagColor = { PK: C.yellow, FK: C.accent, UQ: C.teal, NULL: C.muted };

  const rels = [
    { a: { x: ENTS[0].x + EW, y: ly(ENTS[0], 0) }, b: { x: ENTS[1].x, y: ly(ENTS[1], 1) }, da: -1, db: 1, loop: 0, label: "pide" },
    { a: { x: ENTS[2].x, y: ly(ENTS[2], 0) }, b: { x: ENTS[1].x + EW, y: ly(ENTS[1], 2) }, da: 1, db: -1, loop: 0, label: "es de" },
    { a: { x: ENTS[3].x + EW, y: ly(ENTS[3], 0) }, b: { x: ENTS[2].x + EW, y: ly(ENTS[2], 3) }, da: -1, db: -1, loop: 46, label: "escribe" },
  ] as const;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1">
        {STEPS.map((x, i) => (
          <button key={x.title} type="button" onClick={() => (setPlaying(false), setStep(i))} title={x.title} className="h-1.5 flex-1 rounded-full transition-colors duration-500" style={{ background: i <= step ? C.accent : "color-mix(in srgb, var(--color-fg) 10%, transparent)" }} />
        ))}
      </div>

      {/* Texto de requisitos con marcas animadas */}
      <div className="rounded-2xl border border-[var(--win-line)] bg-ctp-mantle p-4 text-[14px] leading-loose text-ctp-subtext1">
        {TEXT.map((t, i) =>
          typeof t === "string" ? (
            <Fragment key={i}>{t}</Fragment>
          ) : (
            <span
              key={i}
              className="rounded-md px-1 py-0.5 font-medium transition-all duration-500"
              style={step >= 1 ? { background: `color-mix(in srgb, ${MARK[t[1]].color} 20%, transparent)`, color: MARK[t[1]].color, boxShadow: `inset 0 -2px 0 ${MARK[t[1]].color}` } : undefined}
            >
              {t[0]}
            </span>
          ),
        )}
        {step >= 1 && (
          <div className="mt-2 flex animate-fade flex-wrap gap-3 text-[11.5px] leading-normal">
            {Object.values(MARK).map((m) => (
              <span key={m.label} className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm" style={{ background: m.color }} />
                {m.label}
              </span>
            ))}
          </div>
        )}
      </div>

      {step >= 2 && (
        <Stage w={830} h={350} label="Modelo de la biblioteca">
          {step >= 4 &&
            rels.map((r, i) => {
              const d = r.loop ? linkPath(r.a, r.b, r.loop) : linkPath(r.a, r.b);
              return (
                <g key={i} className="lrn-in" style={{ animationDelay: `${i * 250}ms` }}>
                  <path d={d} fill="none" stroke={C.text} strokeWidth={1.5} pathLength={1} className="lrn-draw" style={{ animationDelay: `${i * 250}ms` }} />
                  <CrowEnd x={r.a.x} y={r.a.y} dir={r.da} kind="one" />
                  <CrowEnd x={r.b.x} y={r.b.y} dir={r.db} kind="zeroMany" />
                  <circle r={3.5} fill={C.teal}>
                    <animateMotion dur="2s" repeatCount="indefinite" path={d} begin={`${i * 0.4}s`} />
                  </circle>
                  <text
                    x={r.loop ? r.a.x + r.loop * 0.8 : (r.a.x + r.b.x) / 2}
                    y={r.loop ? (r.a.y + r.b.y) / 2 : Math.min(r.a.y, r.b.y) - 8}
                    textAnchor="middle"
                    fontSize={10.5}
                    fill={C.teal}
                    fontWeight={600}
                  >
                    {r.label}
                  </text>
                </g>
              );
            })}
          {ENTS.map((e, n) => {
            const rows = step >= 3 ? e.cols : [];
            const h = EH + Math.max(1, rows.length) * LH;
            return (
              <g key={e.key} className="lrn-in" style={{ animationDelay: `${n * 140}ms` }}>
                <rect x={e.x} y={e.y} width={EW} height={h} rx={10} fill={C.card} stroke={C.line} style={{ transition: "height .5s var(--ease-out-expo)" }} />
                <path d={`M${e.x} ${e.y + 10}a10 10 0 0 1 10-10h${EW - 20}a10 10 0 0 1 10 10v${EH - 10}h-${EW}z`} fill={e.color} opacity={0.9} />
                <text x={e.x + 10} y={e.y + 19.5} fontSize={12.5} fontWeight={650} fill="#fff">
                  {e.key}
                </text>
                {!rows.length && (
                  <text x={e.x + 10} y={e.y + EH + 15} fontSize={11} fill={C.faint} fontStyle="italic">
                    columnas…
                  </text>
                )}
                {rows.map((c, i) => (
                  <g key={c.name} className="lrn-in" style={{ animationDelay: `${n * 140 + i * 70}ms` }}>
                    <text x={e.x + 10} y={ly(e, i) + 4} fontSize={11.5} fill={C.text} fontFamily="var(--font-mono)" fontWeight={c.tag === "PK" ? 650 : 400}>
                      {c.name}
                    </text>
                    <text x={e.x + EW - 44} y={ly(e, i) + 4} fontSize={10.5} fill={C.muted} textAnchor="end" fontFamily="var(--font-mono)">
                      {c.type}
                    </text>
                    {c.tag && (
                      <g>
                        <rect x={e.x + EW - 38} y={ly(e, i) - 8} width={30} height={16} rx={4} fill={`color-mix(in srgb, ${tagColor[c.tag]} 20%, transparent)`} />
                        <text x={e.x + EW - 23} y={ly(e, i) + 3.5} fontSize={9} textAnchor="middle" fontWeight={700} fill={tagColor[c.tag]}>
                          {c.tag}
                        </text>
                      </g>
                    )}
                  </g>
                ))}
              </g>
            );
          })}
        </Stage>
      )}

      <Note key={step} title={s.title}>
        {s.text}
      </Note>

      <div className="flex flex-wrap items-center gap-2">
        <Btn icon="back" onClick={() => (setPlaying(false), setStep(Math.max(0, step - 1)))} disabled={step === 0}>
          Anterior
        </Btn>
        {step < STEPS.length - 1 ? (
          <>
            <Btn primary icon="chevron" onClick={() => (setPlaying(false), setStep(step + 1))}>
              Siguiente paso
            </Btn>
            <Btn onClick={() => setPlaying((p) => !p)} active={playing}>
              {playing ? "❚❚ Pausar" : "▶ Ver todo animado"}
            </Btn>
          </>
        ) : (
          <Btn primary icon="diagram" onClick={() => onTry(SQL, "Biblioteca")}>
            Abrir este modelo en el diagrama
          </Btn>
        )}
      </div>
    </div>
  );
}

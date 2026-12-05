"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icons";
import { Btn, C } from "./svg";

/** Lección final: preguntas rápidas con explicación inmediata. */

const QUESTIONS: { q: string; options: string[]; ok: number; why: string }[] = [
  {
    q: "Un pedido pertenece a un cliente y un cliente hace muchos pedidos. ¿Dónde va la llave foránea?",
    options: ["clientes.pedido_id", "pedidos.cliente_id", "En una tabla intermedia", "En las dos tablas"],
    ok: 1,
    why: "En una relación 1:N la FK siempre va en el lado “muchos”: cada pedido guarda el id de su único cliente.",
  },
  {
    q: "Estudiantes y cursos: un estudiante toma muchos cursos y un curso tiene muchos estudiantes. ¿Cómo se modela?",
    options: ["cursos.estudiante_id", "Una columna con la lista de cursos", "Una tabla intermedia con estudiante_id y curso_id", "estudiantes.curso1, curso2, curso3"],
    ok: 2,
    why: "Una relación N:M necesita una tabla intermedia; su llave primaria es la pareja (estudiante_id, curso_id).",
  },
  {
    q: "¿Qué hace UNIQUE en una llave foránea?",
    options: ["La convierte en relación 1:1", "Impide que sea NULL", "La vuelve llave primaria", "Nada, es decorativo"],
    ok: 0,
    why: "Si el valor de la FK no puede repetirse, cada fila padre tiene como máximo un hijo: eso es una relación 1:1.",
  },
  {
    q: "Una celda guarda “Teclado, Mouse, Cable”. ¿Qué forma normal se incumple?",
    options: ["Tercera (3FN)", "Segunda (2FN)", "Primera (1FN)", "Ninguna"],
    ok: 2,
    why: "La 1FN exige valores atómicos: una celda, un solo valor. Las listas van en filas separadas.",
  },
  {
    q: "En la tabla pedidos, ciudad depende de cliente y cliente depende de pedido. ¿Qué problema es?",
    options: ["Dependencia parcial (2FN)", "Dependencia transitiva (3FN)", "Grupo repetido (1FN)", "Ninguno"],
    ok: 1,
    why: "pedido → cliente → ciudad es una dependencia transitiva. Se resuelve llevando el cliente a su propia tabla.",
  },
  {
    q: "Hay 4 clientes, uno sin pedidos. ¿Qué JOIN muestra a los 4, aunque no tengan pedidos?",
    options: ["INNER JOIN", "clientes LEFT JOIN pedidos", "clientes RIGHT JOIN pedidos", "CROSS JOIN"],
    ok: 1,
    why: "LEFT JOIN conserva todas las filas de la izquierda; las que no tienen pareja llevan NULL en las columnas de pedidos.",
  },
  {
    q: "Quieres que al borrar un post se borren sus comentarios automáticamente. ¿Qué usas?",
    options: ["ON DELETE RESTRICT", "ON DELETE SET NULL", "ON DELETE CASCADE", "Un trigger obligatoriamente"],
    ok: 2,
    why: "CASCADE propaga el borrado a las filas hijas. Tiene sentido cuando los hijos no existen sin el padre.",
  },
  {
    q: "¿Cuál es la mejor llave primaria para una tabla de personas?",
    options: ["El nombre completo", "Un id numérico o UUID sin significado", "La fecha de nacimiento", "El correo, que puede cambiar"],
    ok: 1,
    why: "Una llave subrogada (id) nunca cambia ni se repite. Nombres, fechas o correos pueden repetirse o cambiar; márcalos UNIQUE si deben ser únicos.",
  },
];

export function LessonQuiz({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const q = QUESTIONS[i];

  const pick = (n: number) => {
    if (picked !== null) return;
    setPicked(n);
    if (n === q.ok) setScore((s) => s + 1);
  };
  const next = () => {
    if (i === QUESTIONS.length - 1) {
      setFinished(true);
      onDone();
      return;
    }
    setI(i + 1);
    setPicked(null);
  };
  const restart = () => {
    setI(0);
    setPicked(null);
    setScore(0);
    setFinished(false);
  };

  if (finished) {
    const pct = Math.round((score / QUESTIONS.length) * 100);
    return (
      <div className="grid animate-rise place-items-center py-8 text-center">
        <div className="relative grid size-32 place-items-center">
          <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
            <circle cx={50} cy={50} r={44} fill="none" stroke="color-mix(in srgb, var(--color-fg) 10%, transparent)" strokeWidth={8} />
            <circle cx={50} cy={50} r={44} fill="none" stroke={pct >= 75 ? C.green : pct >= 50 ? C.yellow : C.red} strokeWidth={8} strokeLinecap="round" pathLength={100} strokeDasharray={`${pct} 100`} style={{ transition: "stroke-dasharray 1s var(--ease-out-expo)" }} />
          </svg>
          <span className="text-[26px] font-bold tabular-nums">
            {score}/{QUESTIONS.length}
          </span>
        </div>
        <h3 className="mt-4 text-[17px] font-semibold">{pct >= 75 ? "¡Excelente! Ya piensas como diseñador de bases de datos" : pct >= 50 ? "¡Bien! Repasa las lecciones donde dudaste" : "Vas empezando: repasa las lecciones y vuelve a intentarlo"}</h3>
        <p className="mt-1 text-[12.5px] text-ctp-overlay1">Ahora prueba diseñar tu propio modelo en el diagrama, o pídeselo al Asistente IA.</p>
        <div className="mt-4">
          <Btn icon="reset" onClick={restart} primary>
            Intentar de nuevo
          </Btn>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-fg/10">
          <div className="h-full rounded-full bg-accent transition-all duration-500" style={{ width: `${((i + (picked !== null ? 1 : 0)) / QUESTIONS.length) * 100}%` }} />
        </div>
        <span className="text-[11.5px] text-ctp-overlay1 tabular-nums">
          {i + 1} / {QUESTIONS.length} · {score} correctas
        </span>
      </div>
      <h3 key={i} className="animate-fade text-[15px] leading-snug font-semibold">
        {q.q}
      </h3>
      <div className="grid gap-2 @2xl:grid-cols-2">
        {q.options.map((o, n) => {
          const state = picked === null ? "idle" : n === q.ok ? "ok" : n === picked ? "bad" : "off";
          return (
            <button
              key={`${i}-${n}`}
              type="button"
              onClick={() => pick(n)}
              disabled={picked !== null}
              className={`lrn-in flex items-center gap-2.5 rounded-xl border px-3.5 py-3 text-left text-[13px] transition-all ${
                state === "ok"
                  ? "border-ctp-green bg-ctp-green/12 text-ctp-text"
                  : state === "bad"
                    ? "lrn-shake border-ctp-red bg-ctp-red/12 text-ctp-text"
                    : state === "off"
                      ? "border-transparent bg-fg/[0.03] text-ctp-overlay1"
                      : "border-transparent bg-fg/[0.05] hover:border-accent/50 hover:bg-fg/[0.08] active:scale-[0.99]"
              }`}
              style={{ animationDelay: `${n * 60}ms` }}
            >
              <span className={`grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold ${state === "ok" ? "bg-ctp-green text-black" : state === "bad" ? "bg-ctp-red text-white" : "bg-fg/10"}`}>
                {state === "ok" ? <Icon name="check" className="size-3.5" /> : state === "bad" ? <Icon name="x" className="size-3.5" /> : String.fromCharCode(65 + n)}
              </span>
              {o}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <div className="flex animate-fade flex-wrap items-center gap-3 rounded-xl bg-fg/[0.04] p-3">
          <p className="min-w-0 flex-1 text-[12.5px] leading-relaxed text-ctp-subtext1">
            <b style={{ color: picked === q.ok ? C.green : C.red }}>{picked === q.ok ? "¡Correcto! " : "No exactamente. "}</b>
            {q.why}
          </p>
          <Btn primary onClick={next}>
            {i === QUESTIONS.length - 1 ? "Ver resultado" : "Siguiente"}
          </Btn>
        </div>
      )}
    </div>
  );
}

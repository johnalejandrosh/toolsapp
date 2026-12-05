"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/icons";
import { SpeedCtx } from "./kit";
import { LessonComms } from "./l-comms";
import { LessonData } from "./l-data";
import { LessonDeploy } from "./l-deploy";
import { LessonRollout } from "./l-rollout";
import { LessonGateway } from "./l-gateway";
import { LessonIntro } from "./l-intro";
import { LessonLab } from "./l-lab";
import { LessonObserve } from "./l-observe";
import { LessonPatterns } from "./l-patterns";
import { LessonQuiz } from "./l-quiz";
import { LessonResilience } from "./l-resilience";
import { LessonSplit } from "./l-split";

/**
 * App "Microservicios": un curso interactivo con escenas animadas.
 * Cada lección es independiente; el progreso se guarda en localStorage.
 */

type Lesson = { id: string; title: string; sub: string; icon: IconName; minutes: number; render: (done: () => void) => ReactNode };

const LESSONS: Lesson[] = [
  { id: "intro", title: "Monolito vs microservicios", sub: "Qué son y cuándo valen la pena", icon: "layers", minutes: 4, render: () => <LessonIntro /> },
  { id: "split", title: "Cómo dividir el sistema", sub: "Dominios, límites y la Ley de Conway", icon: "grid", minutes: 5, render: () => <LessonSplit /> },
  { id: "comms", title: "Comunicación", sub: "Síncrona (REST, gRPC) y asíncrona (eventos)", icon: "chat", minutes: 5, render: () => <LessonComms /> },
  { id: "gateway", title: "API Gateway y descubrimiento", sub: "Puerta de entrada, balanceo y registro", icon: "route", minutes: 5, render: () => <LessonGateway /> },
  { id: "data", title: "Datos y sagas", sub: "Una base por servicio y transacciones distribuidas", icon: "database", minutes: 6, render: () => <LessonData /> },
  { id: "resilience", title: "Resiliencia", sub: "Circuit breaker, timeouts y reintentos", icon: "shield", minutes: 5, render: () => <LessonResilience /> },
  { id: "observe", title: "Observabilidad", sub: "Trazas, logs y métricas", icon: "pulse", minutes: 4, render: () => <LessonObserve /> },
  { id: "deploy", title: "Despliegue y escalado", sub: "Contenedores, Kubernetes y autoescalado", icon: "server", minutes: 4, render: () => <LessonDeploy /> },
  { id: "rollout", title: "Estrategias de despliegue", sub: "Recreate, rolling, blue/green, canary, A/B y shadow", icon: "play", minutes: 10, render: () => <LessonRollout /> },
  { id: "patterns", title: "Patrones y antipatrones", sub: "Strangler fig, BFF, outbox, CQRS…", icon: "star", minutes: 5, render: () => <LessonPatterns /> },
  { id: "lab", title: "Laboratorio de diseño", sub: "Diseña una arquitectura y ponla a prueba", icon: "bolt", minutes: 8, render: () => <LessonLab /> },
  { id: "quiz", title: "Ponte a prueba", sub: "10 preguntas rápidas", icon: "check", minutes: 4, render: (done) => <LessonQuiz onDone={done} /> },
];

const STORE = "micro-learning-v1";
const SPEEDS = [0.5, 1, 2];

const loadDone = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

export function MicroApp() {
  const [current, setCurrent] = useState("intro");
  const [done, setDone] = useState<string[]>(loadDone);
  const [menu, setMenu] = useState(false);
  const [speed, setSpeed] = useState(1);
  const bodyRef = useRef<HTMLDivElement>(null);
  const idx = LESSONS.findIndex((l) => l.id === current);
  const lesson = LESSONS[idx];

  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify(done));
    } catch {}
  }, [done]);

  const markDone = (id: string) => setDone((d) => (d.includes(id) ? d : [...d, id]));
  const go = (id: string) => {
    if (current !== "quiz") markDone(current);
    setCurrent(id);
    setMenu(false);
    bodyRef.current?.scrollTo({ top: 0 });
  };
  const progress = Math.round((done.length / LESSONS.length) * 100);

  const nav = (
    <nav className="flex flex-col gap-0.5 p-2">
      {LESSONS.map((l, i) => {
        const on = l.id === current;
        const ok = done.includes(l.id);
        return (
          <button key={l.id} type="button" onClick={() => go(l.id)} className={`group flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${on ? "bg-accent/12" : "hover:bg-fg/[0.05]"}`}>
            <span className={`grid size-8 shrink-0 place-items-center rounded-lg transition ${on ? "bg-accent text-white" : ok ? "bg-ctp-green/15 text-ctp-green" : "bg-fg/[0.06] text-ctp-overlay1"}`}>
              {ok && !on ? <Icon name="check" className="size-4" /> : <Icon name={l.icon} className="size-4" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className={`block truncate text-[12.5px] font-semibold ${on ? "text-accent" : "text-ctp-text"}`}>
                {i + 1}. {l.title}
              </span>
              <span className="block truncate text-[11px] text-ctp-overlay1">{l.sub}</span>
            </span>
          </button>
        );
      })}
      <div className="mt-3 px-2.5 pb-2">
        <div className="flex items-center justify-between text-[11px] text-ctp-overlay1">
          <span>Tu progreso</span>
          <span className="tabular-nums">{progress}%</span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-fg/10">
          <div className="h-full rounded-full bg-ctp-green transition-all duration-700" style={{ width: `${progress}%` }} />
        </div>
      </div>
    </nav>
  );

  return (
    <SpeedCtx.Provider value={speed}>
      <div className="@container flex h-full min-h-0 flex-col bg-ctp-base">
        <header className="flex shrink-0 items-center gap-3 border-b border-[var(--win-line)] px-4 py-2.5">
          <button type="button" onClick={() => setMenu((v) => !v)} aria-label="Lecciones" className="grid size-8 place-items-center rounded-lg text-ctp-overlay1 hover:bg-fg/[0.06] @3xl:hidden">
            <Icon name="menu" className="size-4" />
          </button>
          <span className="hidden size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#14b8a6] to-[#6366f1] text-white shadow-sm @3xl:grid">
            <Icon name="nodes" className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[14px] font-semibold">Microservicios · aprende viéndolos funcionar</h2>
            <p className="truncate text-[11.5px] text-ctp-overlay1">
              Lección {idx + 1} de {LESSONS.length}: {lesson.title} · ~{lesson.minutes} min
            </p>
          </div>
          <div className="flex items-center gap-0.5 rounded-lg bg-fg/[0.05] p-0.5" role="group" aria-label="Velocidad de las animaciones">
            <span className="hidden px-1.5 text-[11px] text-ctp-overlay1 @2xl:inline">Velocidad</span>
            {SPEEDS.map((s) => (
              <button key={s} type="button" onClick={() => setSpeed(s)} aria-pressed={speed === s} className={`rounded-md px-2 py-1 text-[11.5px] font-semibold tabular-nums transition ${speed === s ? "bg-ctp-base text-accent shadow-sm" : "text-ctp-overlay1 hover:text-ctp-text"}`}>
                {s}×
              </button>
            ))}
          </div>
        </header>

        <div className="relative flex min-h-0 flex-1">
          <aside className="hidden w-64 shrink-0 overflow-y-auto border-r border-[var(--win-line)] @3xl:block">{nav}</aside>
          {menu && <aside className="absolute inset-y-0 left-0 z-10 w-72 animate-drop overflow-y-auto border-r border-[var(--win-line)] bg-ctp-base shadow-2xl @3xl:hidden">{nav}</aside>}

          <div ref={bodyRef} className="min-w-0 flex-1 overflow-y-auto">
            <div key={current} className="mx-auto max-w-5xl animate-rise px-4 py-6 @3xl:px-10 @3xl:py-8">
              <div className="mb-4 flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-accent/12 text-accent">
                  <Icon name={lesson.icon} className="size-5" />
                </span>
                <div>
                  <h3 className="text-[19px] font-semibold tracking-tight">{lesson.title}</h3>
                  <p className="text-[12.5px] text-ctp-overlay1">{lesson.sub}</p>
                </div>
              </div>
              {lesson.render(() => markDone("quiz"))}
              <div className="mt-8 flex items-center justify-between border-t border-[var(--win-line)] pt-4">
                {idx > 0 ? (
                  <button type="button" onClick={() => go(LESSONS[idx - 1].id)} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[12.5px] text-ctp-overlay1 hover:bg-fg/[0.05] hover:text-ctp-text">
                    <Icon name="back" className="size-3.5" />
                    {LESSONS[idx - 1].title}
                  </button>
                ) : (
                  <span />
                )}
                {idx < LESSONS.length - 1 && (
                  <button type="button" onClick={() => go(LESSONS[idx + 1].id)} className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[12.5px] font-semibold text-white transition hover:brightness-110 active:scale-95">
                    Siguiente: {LESSONS[idx + 1].title}
                    <Icon name="chevron" className="size-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </SpeedCtx.Provider>
  );
}

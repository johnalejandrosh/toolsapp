"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/icons";
import { LessonDesign } from "./lesson-design";
import { LessonJoins } from "./lesson-joins";
import type { Dialect, Schema } from "@/lib/er/model";
import { LessonNormalization } from "./lesson-normalization";
import { LessonPatterns } from "./lesson-patterns";
import { LessonPractices } from "./lesson-practices";
import { LessonQuiz } from "./lesson-quiz";
import { LessonRelations } from "./lesson-relations";
import { LessonBasics, LessonIntegrity } from "./lessons-basics";

/**
 * Learning: teoría interactiva de diseño de bases de datos, con diagramas
 * animados. Se abre desde la barra del diagrama ER, junto a "Simular datos".
 */

type LessonId = "diseno" | "llaves" | "relaciones" | "integridad" | "normalizacion" | "joins" | "practicas" | "patrones" | "quiz";
type Lesson = { id: LessonId; title: string; sub: string; icon: IconName; minutes: number };

const LESSONS: Lesson[] = [
  { id: "diseno", title: "De la idea al modelo", sub: "El proceso de diseño paso a paso", icon: "pencil", minutes: 3 },
  { id: "llaves", title: "Tablas y llaves", sub: "Filas, columnas, PK y FK", icon: "key", minutes: 3 },
  { id: "relaciones", title: "Tipos de relaciones", sub: "1:1, 1:N, N:M y recursiva", icon: "link", minutes: 5 },
  { id: "integridad", title: "Integridad referencial", sub: "ON DELETE: cascade, set null, restrict", icon: "lock", minutes: 3 },
  { id: "normalizacion", title: "Normalización", sub: "1FN, 2FN y 3FN con un ejemplo", icon: "layers", minutes: 6 },
  { id: "joins", title: "JOINs", sub: "Cómo se combinan las tablas", icon: "table", minutes: 5 },
  { id: "practicas", title: "Buenas prácticas", sub: "Lo que hace un buen modelo, y el tuyo", icon: "star", minutes: 6 },
  { id: "patrones", title: "Patrones más usados", sub: "Catálogo, cabecera-detalle, N:M, RBAC…", icon: "grid", minutes: 6 },
  { id: "quiz", title: "Ponte a prueba", sub: "8 preguntas rápidas", icon: "check", minutes: 4 },
];

const STORE = "er-learning-v1";
const loadDone = (): LessonId[] => {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

export function Learning({ onClose, onTry, schema, dialect }: { onClose: () => void; onTry: (sql: string, name: string) => void; schema: Schema; dialect: Dialect }) {
  const [current, setCurrent] = useState<LessonId>("diseno");
  const [done, setDone] = useState<LessonId[]>(loadDone);
  const [menu, setMenu] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const idx = LESSONS.findIndex((l) => l.id === current);
  const lesson = LESSONS[idx];

  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify(done));
    } catch {}
  }, [done]);

  const markDone = (id: LessonId) => setDone((d) => (d.includes(id) ? d : [...d, id]));
  const go = (id: LessonId) => {
    if (current !== "quiz") markDone(current);
    setCurrent(id);
    setMenu(false);
    bodyRef.current?.scrollTo({ top: 0 });
  };

  let body: ReactNode;
  switch (current) {
    case "diseno":
      body = <LessonDesign onTry={onTry} />;
      break;
    case "llaves":
      body = <LessonBasics />;
      break;
    case "relaciones":
      body = <LessonRelations />;
      break;
    case "integridad":
      body = <LessonIntegrity />;
      break;
    case "normalizacion":
      body = <LessonNormalization onTry={onTry} />;
      break;
    case "joins":
      body = <LessonJoins />;
      break;
    case "practicas":
      body = <LessonPractices schema={schema} dialect={dialect} />;
      break;
    case "patrones":
      body = <LessonPatterns onTry={onTry} />;
      break;
    case "quiz":
      body = <LessonQuiz onDone={() => markDone("quiz")} />;
      break;
  }

  const progress = Math.round((done.length / LESSONS.length) * 100);

  const nav = (
    <nav className="flex flex-col gap-0.5 p-2">
      {LESSONS.map((l, i) => {
        const on = l.id === current;
        const ok = done.includes(l.id);
        return (
          <button
            key={l.id}
            type="button"
            onClick={() => go(l.id)}
            className={`group flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${on ? "bg-accent/12" : "hover:bg-fg/[0.05]"}`}
          >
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
      <div className="mt-3 px-2.5">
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

  // Pantalla completa dentro de la ventana del diagrama (no se sale de ella)
  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Learning: diseño de bases de datos"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") onClose();
      }}
      className="absolute inset-0 z-50 flex animate-fade flex-col bg-ctp-base outline-none"
    >
      <div className="@container flex min-h-0 w-full flex-1 flex-col">
        <header className="flex shrink-0 items-center gap-3 border-b border-[var(--win-line)] px-4 py-3">
          <button type="button" onClick={() => setMenu((v) => !v)} aria-label="Lecciones" className="grid size-8 place-items-center rounded-lg text-ctp-overlay1 hover:bg-fg/[0.06] @3xl:hidden">
            <Icon name="menu" className="size-4" />
          </button>
          <span className="hidden size-9 shrink-0 place-items-center rounded-xl bg-accent/12 text-accent @3xl:grid">
            <Icon name="book" className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[14px] font-semibold">Learning · Diseño de bases de datos</h2>
            <p className="truncate text-[11.5px] text-ctp-overlay1">
              Lección {idx + 1} de {LESSONS.length}: {lesson.title} · ~{lesson.minutes} min
            </p>
          </div>
          <button type="button" onClick={onClose} title="Volver al diagrama (Esc)" className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--win-line)] px-3 py-1.5 text-[12.5px] font-medium text-ctp-subtext1 transition hover:bg-fg/[0.06] hover:text-ctp-text active:scale-95">
            <Icon name="back" className="size-3.5" />
            Volver al diagrama
          </button>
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
              {body}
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
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icons";
import { EMPTY, type Dialect, type Schema } from "@/lib/er/model";
import { SAMPLES } from "@/lib/er/samples";
import { inputCls } from "./ui";

/**
 * Varios modelos de datos en el mismo navegador. El índice guarda nombre y
 * resumen; cada modelo vive en su propia llave de localStorage.
 */

export type ModelMeta = { id: string; name: string; tables: number; updated: number };
type Index = { active: string; models: ModelMeta[] };

const INDEX = "er-models-v1";
const LEGACY = "er-diagram-v1";
export const modelKey = (id: string) => `er-model:${id}`;
const uid = () => Math.random().toString(36).slice(2, 10);

export function loadIndex(): Index {
  try {
    const v = JSON.parse(localStorage.getItem(INDEX) ?? "null") as Index | null;
    if (v?.models?.length) return v.models.some((m) => m.id === v.active) ? v : { ...v, active: v.models[0].id };
  } catch {}
  // Primera vez: el diagrama que ya existía pasa a ser el primer modelo
  const id = uid();
  let tables = 0;
  try {
    const legacy = localStorage.getItem(LEGACY);
    if (legacy) {
      localStorage.setItem(modelKey(id), legacy);
      tables = JSON.parse(legacy)?.schema?.tables?.length ?? 0;
    }
  } catch {}
  return { active: id, models: [{ id, name: "Mi modelo", tables, updated: Date.now() }] };
}

export function saveIndex(ix: Index) {
  try {
    localStorage.setItem(INDEX, JSON.stringify(ix));
  } catch {}
}

/** Crea los datos de un modelo nuevo antes de abrirlo. */
export function seedModel(id: string, data: { schema: Schema; sql: string; dialect: Dialect }) {
  try {
    localStorage.setItem(modelKey(id), JSON.stringify(data));
  } catch {}
}

export const newModelId = uid;

export function uniqueName(models: ModelMeta[], base: string) {
  const names = new Set(models.map((m) => m.name.toLowerCase()));
  if (!names.has(base.toLowerCase())) return base;
  for (let i = 2; ; i++) if (!names.has(`${base} ${i}`.toLowerCase())) return `${base} ${i}`;
}

const ago = (t: number) => {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return "ahora";
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  return new Date(t).toLocaleDateString("es", { day: "numeric", month: "short" });
};

// ── Selector de modelos (barra de herramientas) ─────────────────────────────

export function ModelMenu({
  models,
  active,
  onOpen,
  onNew,
  onRename,
  onDuplicate,
  onDelete,
}: {
  models: ModelMeta[];
  active: string;
  onOpen: (id: string) => void;
  onNew: () => void;
  onRename: (id: string, name: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const current = models.find((m) => m.id === active);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);

  const sorted = [...models].sort((a, b) => b.updated - a.updated);

  return (
    <div ref={ref} className="relative min-w-0">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          setEditing(null);
          setConfirm(null);
        }}
        title="Tus modelos: cambiar o crear uno nuevo"
        aria-label={`Modelo actual: ${current?.name ?? ""}`}
        aria-expanded={open}
        className={`inline-flex h-8 max-w-44 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-semibold transition-all active:scale-95 ${open ? "bg-accent/12 text-accent" : "text-ctp-text hover:bg-fg/[0.06]"}`}
      >
        <Icon name="layers" className="size-4 shrink-0" />
        <span className="truncate">{current?.name ?? "Modelo"}</span>
        <Icon name="chevron" className={`size-3 shrink-0 opacity-60 transition-transform ${open ? "-rotate-90" : "rotate-90"}`} />
      </button>

      {open && (
        <div
          className="absolute top-10 left-0 z-40 w-80 animate-drop rounded-2xl border border-[var(--win-line)] bg-ctp-base p-2 shadow-2xl"
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Escape") setOpen(false);
          }}
        >
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onNew();
            }}
            className="flex h-9 w-full items-center gap-2 rounded-xl bg-accent px-3 text-[12.5px] font-semibold text-white transition hover:brightness-110 active:scale-[0.98]"
          >
            <Icon name="plus" className="size-4" />
            Nuevo modelo
            <kbd className="ml-auto rounded bg-white/20 px-1.5 text-[10px] font-medium">⇧N</kbd>
          </button>
          <p className="mt-2.5 mb-1 px-2 text-[10.5px] font-semibold tracking-wide text-ctp-overlay1 uppercase">Tus modelos · {models.length}</p>
          <ul className="max-h-72 space-y-0.5 overflow-y-auto">
            {sorted.map((m) => {
              const on = m.id === active;
              if (editing === m.id)
                return (
                  <li key={m.id} className="px-1 py-1">
                    <input
                      autoFocus
                      defaultValue={m.name}
                      maxLength={60}
                      aria-label="Nombre del modelo"
                      className={inputCls}
                      onFocus={(e) => e.currentTarget.select()}
                      onBlur={(e) => {
                        const v = e.currentTarget.value.trim();
                        if (v && v !== m.name) onRename(m.id, v);
                        setEditing(null);
                      }}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === "Enter") e.currentTarget.blur();
                        if (e.key === "Escape") setEditing(null);
                      }}
                    />
                  </li>
                );
              if (confirm === m.id)
                return (
                  <li key={m.id} className="flex items-center gap-1.5 rounded-xl bg-ctp-red/10 px-2.5 py-2 text-[12px]">
                    <span className="min-w-0 flex-1 truncate">
                      ¿Eliminar <b>{m.name}</b>?
                    </span>
                    <button type="button" onClick={() => setConfirm(null)} className="rounded-md px-2 py-1 text-[11.5px] font-medium hover:bg-fg/[0.08]">
                      No
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirm(null);
                        onDelete(m.id);
                      }}
                      className="rounded-md bg-ctp-red px-2 py-1 text-[11.5px] font-semibold text-white hover:brightness-110"
                    >
                      Eliminar
                    </button>
                  </li>
                );
              return (
                <li key={m.id} className={`group flex items-center gap-1 rounded-xl pr-1 transition ${on ? "bg-accent/10" : "hover:bg-fg/[0.05]"}`}>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      if (!on) onOpen(m.id);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2 text-left"
                  >
                    <span className={`grid size-7 shrink-0 place-items-center rounded-lg ${on ? "bg-accent text-white" : "bg-fg/[0.06] text-ctp-overlay1"}`}>
                      <Icon name="diagram" className="size-3.5" />
                    </span>
                    <span className="min-w-0">
                      <span className={`block truncate text-[12.5px] font-semibold ${on ? "text-accent" : ""}`}>{m.name}</span>
                      <span className="block text-[11px] text-ctp-overlay1">
                        {m.tables} {m.tables === 1 ? "tabla" : "tablas"} · {ago(m.updated)}
                      </span>
                    </span>
                  </button>
                  <span className="flex shrink-0 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
                    <IconBtn icon="pencil" label="Renombrar" onClick={() => setEditing(m.id)} />
                    <IconBtn icon="copy" label="Duplicar" onClick={() => onDuplicate(m.id)} />
                    <IconBtn icon="trash" label="Eliminar" onClick={() => setConfirm(m.id)} disabled={models.length < 2} />
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function IconBtn({ icon, label, onClick, disabled }: { icon: "pencil" | "copy" | "trash"; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" title={disabled ? "Debe quedar al menos un modelo" : label} aria-label={label} onClick={onClick} disabled={disabled} className="grid size-7 place-items-center rounded-lg text-ctp-overlay1 transition hover:bg-fg/[0.08] hover:text-ctp-text disabled:opacity-30">
      <Icon name={icon} className="size-3.5" />
    </button>
  );
}

// ── Diálogo: nuevo modelo ───────────────────────────────────────────────────

export type NewModelChoice = { name: string; start: "blank" | "ai" | "sample"; sample?: string; dialect: Dialect };

const DIALECTS: { id: Dialect; label: string }[] = [
  { id: "postgres", label: "PostgreSQL" },
  { id: "mysql", label: "MySQL" },
  { id: "sqlite", label: "SQLite" },
  { id: "sqlserver", label: "SQL Server" },
];

export function NewModelDialog({ models, dialect, onCreate, onClose }: { models: ModelMeta[]; dialect: Dialect; onCreate: (c: NewModelChoice) => void; onClose: () => void }) {
  const [name, setName] = useState(() => uniqueName(models, "Nuevo modelo"));
  const [start, setStart] = useState<NewModelChoice["start"]>("blank");
  const [sample, setSample] = useState(SAMPLES[0].id);
  const [dia, setDia] = useState<Dialect>(dialect);
  const submit = () => onCreate({ name: uniqueName(models, name.trim() || "Nuevo modelo"), start, sample, dialect: dia });

  const options: { id: NewModelChoice["start"]; icon: "plus" | "sparkle" | "diagram"; title: string; text: string }[] = [
    { id: "blank", icon: "plus", title: "En blanco", text: "Un lienzo vacío para crear tus tablas" },
    { id: "ai", icon: "sparkle", title: "Con el Asistente IA", text: "Describe tu proyecto y la IA lo arma" },
    { id: "sample", icon: "diagram", title: "Desde un ejemplo", text: "Parte de un modelo listo y adáptalo" },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Nuevo modelo"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") onClose();
      }}
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
      className="absolute inset-0 z-50 grid animate-fade place-items-center bg-black/25 p-4 backdrop-blur-[2px]"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="w-full max-w-md animate-drop rounded-2xl border border-[var(--win-line)] bg-ctp-base p-5 shadow-2xl"
      >
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-accent/12 text-accent">
            <Icon name="layers" className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-semibold tracking-tight">Nuevo modelo</h2>
            <p className="text-[12px] text-ctp-overlay1">Tu modelo actual queda guardado; vuelve a él desde el selector.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="grid size-8 place-items-center rounded-lg text-ctp-overlay1 hover:bg-fg/[0.06] hover:text-ctp-text">
            <Icon name="x" className="size-4" />
          </button>
        </div>

        <label className="mt-4 block text-[11.5px] font-semibold text-ctp-subtext1">
          Nombre
          <input autoFocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onFocus={(e) => e.currentTarget.select()} className={`${inputCls} mt-1 h-9 text-[13px]`} />
        </label>

        <p className="mt-4 mb-1.5 text-[11.5px] font-semibold text-ctp-subtext1">¿Cómo quieres empezar?</p>
        <div className="grid gap-1.5">
          {options.map((o) => {
            const on = start === o.id;
            return (
              <button
                key={o.id}
                type="button"
                onClick={() => setStart(o.id)}
                aria-pressed={on}
                className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${on ? "border-accent bg-accent/8" : "border-[var(--win-line)] hover:bg-fg/[0.04]"}`}
              >
                <span className={`grid size-8 shrink-0 place-items-center rounded-lg transition ${on ? "bg-accent text-white" : "bg-fg/[0.06] text-ctp-overlay1"}`}>
                  <Icon name={o.icon} className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-[12.5px] font-semibold ${on ? "text-accent" : ""}`}>{o.title}</span>
                  <span className="block text-[11.5px] text-ctp-overlay1">{o.text}</span>
                </span>
                <span className={`size-4 shrink-0 rounded-full border-2 transition ${on ? "border-accent bg-accent shadow-[inset_0_0_0_2px_var(--color-ctp-base)]" : "border-fg/20"}`} />
              </button>
            );
          })}
        </div>

        {start === "sample" && (
          <div className="mt-2 grid animate-fade grid-cols-2 gap-1.5">
            {SAMPLES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSample(s.id)}
                title={s.hint}
                className={`truncate rounded-lg px-2.5 py-1.5 text-left text-[12px] font-medium transition ${sample === s.id ? "bg-accent/12 text-accent" : "bg-fg/[0.05] hover:bg-fg/[0.08]"}`}
              >
                {s.name}
              </button>
            ))}
          </div>
        )}

        <p className="mt-4 mb-1.5 text-[11.5px] font-semibold text-ctp-subtext1">Motor de base de datos</p>
        <div className="flex flex-wrap gap-1">
          {DIALECTS.map((d) => (
            <button key={d.id} type="button" onClick={() => setDia(d.id)} className={`rounded-lg px-2.5 py-1 text-[12px] font-medium transition ${dia === d.id ? "bg-accent text-white" : "bg-fg/[0.06] text-ctp-subtext1 hover:bg-fg/[0.1]"}`}>
              {d.label}
            </button>
          ))}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="h-9 rounded-xl px-4 text-[12.5px] font-medium text-ctp-subtext1 hover:bg-fg/[0.06]">
            Cancelar
          </button>
          <button type="submit" className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-accent px-4 text-[12.5px] font-semibold text-white transition hover:brightness-110 active:scale-[0.98]">
            <Icon name="plus" className="size-4" />
            Crear modelo
          </button>
        </div>
      </form>
    </div>
  );
}

export const EMPTY_MODEL = (dialect: Dialect) => ({ schema: EMPTY, sql: "", dialect });

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/ui/icons";
import {
  emptyForm,
  fromForm,
  linkedRows,
  lookup,
  planDelete,
  sqlDelete,
  sqlInsert,
  sqlUpdate,
  subtitleOf,
  titleOf,
  toForm,
  validate,
  type Entity,
  type Errors,
  type Field,
  type FormValues,
  type ManyLink,
  type Row,
} from "@/lib/er/app-sim";
import { Avatar, Chip, EntityTile, plural, SqlBlock, useSim, type FormReq } from "./parts";

const inputCls =
  "h-10 w-full rounded-xl border bg-ctp-base px-3 text-[13px] text-ctp-text outline-none transition placeholder:text-ctp-overlay0 focus:border-accent focus:ring-3 focus:ring-accent/15 disabled:opacity-60";
const border = (err?: string) => (err ? "border-ctp-red/70" : "border-fg/[0.12]");

// ── Selector de registro (llave foránea) ────────────────────────────────────

export function RecordPicker({
  target,
  value,
  onPick,
  optional,
  exclude,
  err,
  placeholder,
  onCreate,
  multi,
}: {
  target: Entity;
  value: Row | null;
  onPick: (r: Row | null) => void;
  optional?: boolean;
  exclude?: Set<string>;
  err?: string;
  placeholder?: string;
  onCreate?: () => void;
  multi?: boolean;
}) {
  const { app, store } = useSim();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);

  const items = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (store[target.id] ?? [])
      .filter((r) => !exclude?.has(r.k))
      .map((r) => ({ r, t: titleOf(app, target, r, store), sub: subtitleOf(app, store, target, r) }))
      .filter((x) => !s || x.t.toLowerCase().includes(s) || x.sub.toLowerCase().includes(s))
      .slice(0, 80);
  }, [app, store, target, q, exclude]);

  const label = value ? titleOf(app, target, value, store) : "";

  return (
    <div ref={ref} className="relative">
      {multi ? (
        <button type="button" onClick={() => setOpen((v) => !v)} className="inline-flex h-8 items-center gap-1 rounded-full border border-dashed border-fg/20 px-3 text-[12px] font-medium text-ctp-subtext1 transition hover:border-accent hover:text-accent">
          <Icon name="plus" className="size-3.5" />
          {placeholder}
        </button>
      ) : (
        <button type="button" onClick={() => setOpen((v) => !v)} className={`${inputCls} ${border(err)} flex items-center gap-2 text-left ${open ? "border-accent ring-3 ring-accent/15" : ""}`}>
          {value ? (
            <>
              <Avatar e={target} title={label} size="sm" />
              <span className="min-w-0 flex-1 truncate font-medium">{label}</span>
              <span className="hidden max-w-[40%] truncate text-[11.5px] text-ctp-overlay1 @md:inline">{subtitleOf(app, store, target, value)}</span>
            </>
          ) : (
            <span className="flex-1 truncate text-ctp-overlay0">{placeholder ?? `Elegir ${target.singular.toLowerCase()}…`}</span>
          )}
          <Icon name="chevron" className={`size-3.5 shrink-0 text-ctp-overlay1 transition-transform ${open ? "-rotate-90" : "rotate-90"}`} />
        </button>
      )}
      {open && (
        <div className="absolute top-full right-0 left-0 z-30 mt-1.5 min-w-64 animate-drop overflow-hidden rounded-2xl border border-[var(--win-line)] bg-ctp-base shadow-2xl">
          <div className="relative border-b border-[var(--win-line)] p-2">
            <Icon name="search" className="pointer-events-none absolute top-1/2 left-4.5 size-3.5 -translate-y-1/2 text-ctp-overlay1" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Escape") setOpen(false);
                if (e.key === "Enter" && items[0]) {
                  e.preventDefault();
                  onPick(items[0].r);
                  setOpen(multi ?? false);
                  setQ("");
                }
              }}
              placeholder={`Buscar ${target.label.toLowerCase()}`}
              className="h-8 w-full rounded-lg bg-fg/[0.05] pr-2 pl-7 text-[12.5px] outline-none"
            />
          </div>
          <ul className="max-h-60 overflow-y-auto p-1">
            {optional && !multi && (
              <li>
                <button type="button" onClick={() => (onPick(null), setOpen(false))} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] text-ctp-overlay1 hover:bg-fg/[0.05]">
                  <span className="grid size-6 place-items-center rounded-md bg-fg/[0.06]">
                    <Icon name="minus" className="size-3" />
                  </span>
                  Ninguno
                </button>
              </li>
            )}
            {items.map(({ r, t, sub }) => (
              <li key={r.k}>
                <button
                  type="button"
                  onClick={() => {
                    onPick(r);
                    if (!multi) setOpen(false);
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition hover:bg-fg/[0.05] ${value?.k === r.k ? "bg-accent/10" : ""}`}
                >
                  <Avatar e={target} title={t} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-medium">{t}</span>
                    {sub && <span className="block truncate text-[11px] text-ctp-overlay1">{sub}</span>}
                  </span>
                  {value?.k === r.k && <Icon name="check" className="size-3.5 text-accent" />}
                </button>
              </li>
            ))}
            {!items.length && <li className="px-3 py-4 text-center text-[12px] text-ctp-overlay1">{q ? "Sin resultados" : `No hay ${target.label.toLowerCase()} disponibles`}</li>}
          </ul>
          {onCreate && (
            <button type="button" onClick={() => (setOpen(false), onCreate())} className="flex w-full items-center gap-2 border-t border-[var(--win-line)] px-3.5 py-2.5 text-left text-[12.5px] font-semibold text-accent hover:bg-accent/8">
              <Icon name="plus" className="size-3.5" />
              Crear {target.singular.toLowerCase()} nuevo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ── Etiquetas N:M ──────────────────────────────────────────────────────────

export function LinkEditor({ link, rows, onChange }: { link: ManyLink; rows: Row[]; onChange: (rows: Row[]) => void }) {
  const { app, store, edit } = useSim();
  const target = app.byId.get(link.target)!;
  const keys = useMemo(() => new Set(rows.map((r) => r.k)), [rows]);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {rows.map((r) => {
        const t = titleOf(app, target, r, store);
        return (
          <span key={r.k} className="inline-flex h-8 animate-pop items-center gap-1.5 rounded-full bg-fg/[0.06] py-1 pr-1 pl-1 text-[12px] font-medium">
            <Avatar e={target} title={t} size="sm" />
            <span className="max-w-40 truncate">{t}</span>
            <button type="button" aria-label={`Quitar ${t}`} onClick={() => onChange(rows.filter((x) => x !== r))} className="grid size-5 place-items-center rounded-full text-ctp-overlay1 hover:bg-ctp-red/15 hover:text-ctp-red">
              <Icon name="x" className="size-3" />
            </button>
          </span>
        );
      })}
      <RecordPicker
        multi
        target={target}
        value={null}
        exclude={keys}
        placeholder={rows.length ? "Agregar" : `Agregar ${target.label.toLowerCase()}`}
        onPick={(r) => r && onChange([...rows, r])}
        onCreate={() => edit(target, null, { onSaved: (r) => onChange([...rows, r]) })}
      />
    </div>
  );
}

// ── Campo de formulario ────────────────────────────────────────────────────

function FieldInput({ f, value, set, err, locked, onCreateRef }: { f: Field; value: FormValues[string]; set: (v: FormValues[string]) => void; err?: string; locked?: boolean; onCreateRef: (target: Entity) => void }) {
  const { app, store } = useSim();
  const s = value === null || value === undefined ? "" : String(value);

  if (f.fk) {
    const target = app.byId.get(f.fk.target)!;
    const row = s ? (lookup(store, target.id, f.fk.targetCol).get(s) ?? null) : null;
    if (locked && row)
      return (
        <div className="flex h-10 items-center gap-2 rounded-xl bg-fg/[0.04] px-3 text-[13px]">
          <Avatar e={target} title={titleOf(app, target, row, store)} size="sm" />
          <span className="flex-1 truncate font-medium">{titleOf(app, target, row, store)}</span>
          <Icon name="lock" className="size-3.5 text-ctp-overlay1" />
        </div>
      );
    return <RecordPicker target={target} value={row} optional={!f.required} err={err} onPick={(r) => set(r ? String(r.v[f.fk!.targetCol]) : "")} onCreate={() => onCreateRef(target)} />;
  }
  if (f.kind === "bool")
    return (
      <button type="button" role="switch" aria-checked={!!value} onClick={() => set(!value)} className="inline-flex items-center gap-2.5 py-1.5 text-[13px]">
        <span className={`relative h-6 w-10 rounded-full transition ${value ? "bg-accent" : "bg-fg/15"}`}>
          <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${value ? "left-[18px]" : "left-0.5"}`} />
        </span>
        <span className={value ? "font-medium" : "text-ctp-overlay1"}>{value ? "Sí" : "No"}</span>
      </button>
    );
  if (f.kind === "enum" && f.options) {
    const opts = f.options.map(String);
    if (opts.length <= 5 && opts.every((o) => o.length < 16))
      return (
        <div className="flex flex-wrap gap-1.5">
          {!f.required && (
            <button type="button" onClick={() => set("")} className={`rounded-full px-3 py-1.5 text-[12px] font-medium transition ${!s ? "bg-fg/[0.12] text-ctp-text" : "bg-fg/[0.05] text-ctp-overlay1 hover:bg-fg/[0.09]"}`}>
              Ninguno
            </button>
          )}
          {opts.map((o) => (
            <button key={o} type="button" onClick={() => set(o)} className={`rounded-full px-3 py-1.5 text-[12px] font-medium ring-1 transition ${s === o ? "bg-accent text-white ring-accent" : "bg-ctp-base ring-fg/[0.12] hover:ring-accent/50"}`}>
              {o}
            </button>
          ))}
        </div>
      );
    return (
      <select value={s} onChange={(e) => set(e.target.value)} className={`${inputCls} ${border(err)} cursor-pointer`}>
        <option value="">{f.required ? "Elige una opción…" : "Ninguno"}</option>
        {opts.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    );
  }
  if (f.kind === "longtext" || f.kind === "json")
    return (
      <textarea
        value={s}
        onChange={(e) => set(e.target.value)}
        rows={f.kind === "json" ? 4 : 3}
        className={`${inputCls} ${border(err)} h-auto resize-y py-2.5 leading-relaxed ${f.kind === "json" ? "font-mono text-[12px]" : ""}`}
        placeholder={f.kind === "json" ? '{ "clave": "valor" }' : undefined}
      />
    );
  if (f.kind === "blob") return <p className="rounded-xl bg-fg/[0.04] px-3 py-2.5 text-[12px] text-ctp-overlay1">Archivo binario: no se simula.</p>;
  if (f.kind === "money" || f.kind === "int" || f.kind === "dec")
    return (
      <div className="relative">
        {f.kind === "money" && <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[13px] text-ctp-overlay1">$</span>}
        <input value={s} onChange={(e) => set(e.target.value)} inputMode={f.kind === "int" ? "numeric" : "decimal"} className={`${inputCls} ${border(err)} tabular-nums ${f.kind === "money" ? "pl-7" : ""}`} placeholder="0" />
      </div>
    );
  if (f.kind === "color")
    return (
      <div className="flex items-center gap-2">
        <input type="color" value={/^#[0-9a-f]{6}$/i.test(s) ? s : "#6366f1"} onChange={(e) => set(e.target.value)} className="size-10 cursor-pointer rounded-xl border border-fg/[0.12] bg-transparent p-1" />
        <input value={s} onChange={(e) => set(e.target.value)} className={`${inputCls} ${border(err)} font-mono`} />
      </div>
    );
  const type = { email: "email", url: "url", phone: "tel", password: "password", date: "date", datetime: "datetime-local", time: "time" }[f.kind as string] ?? "text";
  return (
    <input
      type={type}
      value={s}
      onChange={(e) => set(e.target.value)}
      maxLength={f.maxLen && f.maxLen < 100000 ? f.maxLen + 20 : undefined}
      className={`${inputCls} ${border(err)} ${f.kind === "uuid" ? "font-mono text-[12px]" : ""}`}
      placeholder={f.kind === "email" ? "nombre@correo.com" : f.kind === "url" ? "https://" : undefined}
    />
  );
}

// ── Panel de formulario ────────────────────────────────────────────────────

export function FormDrawer({ req, depth, onSave, onClose }: { req: FormReq; depth: number; onSave: (values: FormValues, links: Map<string, Row[]>) => Row | null; onClose: () => void }) {
  const sim = useSim();
  const { app, store, dialect, learn, edit } = sim;
  const e = app.byId.get(req.e)!;
  const [values, setValues] = useState<FormValues>(() => (req.row ? Object.fromEntries(e.fields.map((f) => [f.id, toForm(f, req.row!.v[f.id])])) : emptyForm(e, req.preset)));
  const [links, setLinks] = useState<Map<string, Row[]>>(() => new Map(e.many.map((l) => [l.id, req.row ? linkedRows(store, l, req.row) : []])));
  const [tried, setTried] = useState(false);
  const errors: Errors = useMemo(() => (tried ? validate(app, store, e, values, req.row) : {}), [tried, app, store, e, values, req.row]);
  const lock = new Set(req.lock ?? []);
  const set = (id: string, v: FormValues[string]) => setValues((x) => ({ ...x, [id]: v }));

  const shown = e.fields.filter((f) => !f.auto && !(req.row && f.col.pk && !f.fk));
  const autos = e.fields.filter((f) => f.auto && f.auto !== "updated");
  const autoNow = autos.filter((f) => !req.row || f.auto !== "pk");
  const main = shown.filter((f) => e.title.includes(f.id) || (!f.fk && !["date", "datetime", "time", "longtext", "json"].includes(f.kind)));
  const rels = shown.filter((f) => f.fk && !e.title.includes(f.id));
  const dates = shown.filter((f) => !f.fk && ["date", "datetime", "time"].includes(f.kind));
  const long = shown.filter((f) => !f.fk && ["longtext", "json"].includes(f.kind) && !e.title.includes(f.id));
  const pkRead = req.row ? e.pk.filter((f) => !f.fk) : [];

  let preview = "";
  if (learn) {
    const v = Object.fromEntries(e.fields.map((f) => [f.id, fromForm(f, values[f.id] ?? null)]));
    preview = req.row ? sqlUpdate(e, req.row, { k: req.row.k, v: { ...req.row.v, ...Object.fromEntries(shown.map((f) => [f.id, v[f.id]])) } }, dialect) : sqlInsert(e, { k: "", v }, dialect);
  }

  const submit = () => {
    setTried(true);
    const errs = validate(app, store, e, values, req.row);
    if (Object.keys(errs).length) {
      document.getElementById(`sim-f-${depth}-${Object.keys(errs)[0]}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const row = onSave(values, links);
    if (row) req.onSaved?.(row);
  };

  const group = (title: string, fields: Field[]) =>
    fields.length > 0 && (
      <section className="space-y-3.5">
        <h4 className="text-[11px] font-semibold tracking-wide text-ctp-overlay1 uppercase">{title}</h4>
        {fields.map((f) => (
          <div key={f.id} id={`sim-f-${depth}-${f.id}`}>
            <div className="mb-1.5 flex items-baseline gap-1.5">
              <label className="text-[12.5px] font-semibold text-ctp-subtext1">{f.label}</label>
              {f.required && <span className="text-[12px] text-ctp-red">*</span>}
              {(f.col.unique || (f.col.pk && e.pk.length === 1)) && <span className="rounded bg-ctp-teal/12 px-1 text-[9.5px] font-bold text-ctp-teal">ÚNICO</span>}
              {f.maxLen !== undefined && typeof values[f.id] === "string" && (values[f.id] as string).length > f.maxLen * 0.7 && (
                <span className={`ml-auto text-[10.5px] tabular-nums ${(values[f.id] as string).length > f.maxLen ? "text-ctp-red" : "text-ctp-overlay1"}`}>
                  {(values[f.id] as string).length}/{f.maxLen}
                </span>
              )}
            </div>
            <FieldInput
              f={f}
              value={values[f.id]}
              set={(v) => set(f.id, v)}
              err={errors[f.id]}
              locked={lock.has(f.id)}
              onCreateRef={(target) => edit(target, null, { onSaved: (r) => set(f.id, String(r.v[f.fk!.targetCol])) })}
            />
            {errors[f.id] && (
              <p className="mt-1 flex animate-fade items-center gap-1 text-[11.5px] font-medium text-ctp-red">
                <Icon name="info" className="size-3.5" />
                {errors[f.id]}
              </p>
            )}
          </div>
        ))}
      </section>
    );

  return (
    <div className="absolute inset-0 z-40 flex justify-end" onPointerDown={(ev) => ev.target === ev.currentTarget && onClose()}>
      {depth === 0 && <div className="pointer-events-none absolute inset-0 animate-fade bg-black/20 backdrop-blur-[1px]" />}
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          submit();
        }}
        onKeyDown={(ev) => {
          if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) {
            ev.preventDefault();
            submit();
          }
        }}
        className="@container relative flex h-full w-[460px] max-w-full flex-col border-l border-[var(--win-line)] bg-ctp-base shadow-2xl"
        style={{ animation: "sim-slide .32s var(--ease-out-expo) both", marginRight: depth * 14 }}
      >
        <header className="flex items-center gap-3 border-b border-[var(--win-line)] px-5 py-4">
          <EntityTile e={e} />
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-[15px] font-semibold tracking-tight">{req.row ? `Editar ${e.singular.toLowerCase()}` : `Nuevo ${e.singular.toLowerCase()}`}</h3>
            <p className="truncate text-[12px] text-ctp-overlay1">{req.row ? titleOf(app, e, req.row, store) : `Se guardará en ${e.label.toLowerCase()}`}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="grid size-8 place-items-center rounded-lg text-ctp-overlay1 hover:bg-fg/[0.06] hover:text-ctp-text">
            <Icon name="x" className="size-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {(autos.length > 0 || pkRead.length > 0) && (
            <p className="flex items-start gap-2 rounded-xl bg-accent/8 px-3 py-2.5 text-[12px] leading-snug text-ctp-subtext1">
              <Icon name="sparkle" className="mt-0.5 size-3.5 shrink-0 text-accent" />
              <span>
                {req.row && pkRead.length > 0 && (
                  <>
                    {pkRead.map((f) => f.label).join(", ")}: <b className="font-mono">{pkRead.map((f) => String(req.row!.v[f.id])).join(", ")}</b> (llave, no se edita).{" "}
                  </>
                )}
                {autoNow.length > 0 && (
                  <>
                    <b>{autoNow.map((f) => f.label).join(", ")}</b> se completa{autoNow.length > 1 ? "n" : ""} solo.
                  </>
                )}
              </span>
            </p>
          )}
          {group("Datos principales", main)}
          {group("Relacionado con", rels)}
          {group("Fechas", dates)}
          {group("Detalles", long)}
          {e.many.length > 0 && (
            <section className="space-y-3.5">
              <h4 className="text-[11px] font-semibold tracking-wide text-ctp-overlay1 uppercase">Asociaciones</h4>
              {e.many.map((l) => (
                <div key={l.id}>
                  <p className="mb-1.5 text-[12.5px] font-semibold text-ctp-subtext1">{l.label}</p>
                  <LinkEditor link={l} rows={links.get(l.id) ?? []} onChange={(rows) => setLinks((m) => new Map(m).set(l.id, rows))} />
                </div>
              ))}
            </section>
          )}
          {learn && (
            <section className="animate-fade">
              <h4 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-accent uppercase">
                <Icon name="code" className="size-3.5" />
                SQL que se ejecutará
              </h4>
              <SqlBlock code={preview} />
            </section>
          )}
        </div>

        <footer className="flex items-center gap-2 border-t border-[var(--win-line)] px-5 py-3.5">
          {tried && Object.keys(errors).length > 0 ? (
            <span className="flex-1 text-[12px] font-medium text-ctp-red">Revisa {Object.keys(errors).length === 1 ? "1 campo" : `${Object.keys(errors).length} campos`}</span>
          ) : (
            <span className="hidden flex-1 text-[11px] text-ctp-overlay0 @sm:block">⌘ Enter para guardar</span>
          )}
          <button type="button" onClick={onClose} className="ml-auto h-9 rounded-xl px-4 text-[12.5px] font-medium text-ctp-subtext1 hover:bg-fg/[0.06]">
            Cancelar
          </button>
          <button type="submit" className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-accent px-4 text-[12.5px] font-semibold text-white shadow-sm transition hover:brightness-110 active:scale-[0.97]">
            <Icon name="check" className="size-4" />
            {req.row ? "Guardar cambios" : `Crear ${e.singular.toLowerCase()}`}
          </button>
        </footer>
      </form>
    </div>
  );
}

// ── Confirmar borrado ──────────────────────────────────────────────────────

export function DeleteDialog({ e, row, onConfirm, onClose }: { e: Entity; row: Row; onConfirm: () => void; onClose: () => void }) {
  const { app, store, dialect, learn } = useSim();
  const plan = useMemo(() => planDelete(app, store, e.id, [row.k]), [app, store, e, row]);
  const title = titleOf(app, e, row, store);
  const cascades = [...plan.deletes].filter(([t]) => t !== e.id || plan.deletes.get(t)!.size > 1).map(([t, keys]) => ({ e: app.byId.get(t)!, n: t === e.id ? keys.size - 1 : keys.size }));
  const nulls = new Map<string, number>();
  for (const n of plan.nulls) nulls.set(n.table, (nulls.get(n.table) ?? 0) + 1);
  const blocked = plan.blockers.length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Eliminar ${title}`}
      className="absolute inset-0 z-50 grid animate-fade place-items-center bg-black/25 p-4 backdrop-blur-[2px]"
      onPointerDown={(ev) => ev.target === ev.currentTarget && onClose()}
    >
      <div className="w-full max-w-md animate-drop rounded-2xl border border-[var(--win-line)] bg-ctp-base p-5 shadow-2xl">
        <div className="flex items-start gap-3">
          <span className={`grid size-11 shrink-0 place-items-center rounded-2xl ${blocked ? "bg-ctp-yellow/15 text-ctp-yellow" : "bg-ctp-red/12 text-ctp-red"}`}>
            <Icon name={blocked ? "lock" : "trash"} className="size-5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold tracking-tight">{blocked ? "No se puede eliminar" : `¿Eliminar ${e.singular.toLowerCase()}?`}</h3>
            <p className="mt-0.5 truncate text-[13px] text-ctp-subtext1">{title}</p>
          </div>
        </div>

        {blocked ? (
          <div className="mt-4 space-y-2">
            {plan.blockers.map((b, i) => {
              const be = app.byId.get(b.table)!;
              return (
                <div key={i} className="flex items-center gap-2.5 rounded-xl bg-ctp-yellow/10 px-3 py-2.5 text-[12.5px]">
                  <EntityTile e={be} size="sm" />
                  <span className="min-w-0 flex-1">
                    Tiene <b>{plural(b.count, be)}</b> que {b.count === 1 ? "lo usa" : "lo usan"}.
                    <span className="block text-[11.5px] text-ctp-overlay1">
                      {b.why === "notnull" ? "La regla es SET NULL, pero esa columna no admite vacíos." : `La relación es ${b.rel.onDelete ?? "NO ACTION"}: protege a los registros hijos.`}
                    </span>
                  </span>
                </div>
              );
            })}
            <p className="pt-1 text-[12px] leading-relaxed text-ctp-overlay1">Elimina o reasigna primero esos registros, o cambia la regla ON DELETE a CASCADE o SET NULL en el diagrama.</p>
          </div>
        ) : (
          (cascades.length > 0 || nulls.size > 0) && (
            <div className="mt-4 space-y-2">
              {cascades.map((c) => (
                <div key={c.e.id} className="flex items-center gap-2.5 rounded-xl bg-ctp-red/8 px-3 py-2.5 text-[12.5px]">
                  <EntityTile e={c.e} size="sm" />
                  <span>
                    También se eliminarán <b>{plural(c.n, c.e)}</b> <span className="text-ctp-overlay1">(CASCADE)</span>
                  </span>
                </div>
              ))}
              {[...nulls].map(([t, n]) => {
                const ne = app.byId.get(t)!;
                return (
                  <div key={t} className="flex items-center gap-2.5 rounded-xl bg-fg/[0.05] px-3 py-2.5 text-[12.5px]">
                    <EntityTile e={ne} size="sm" />
                    <span>
                      <b>{plural(n, ne)}</b> quedarán sin {e.singular.toLowerCase()} <span className="text-ctp-overlay1">(SET NULL)</span>
                    </span>
                  </div>
                );
              })}
            </div>
          )
        )}

        {learn && !blocked && <SqlBlock code={sqlDelete(app, store, plan, dialect)} className="mt-4" />}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" autoFocus={blocked} onClick={onClose} className="h-9 rounded-xl px-4 text-[12.5px] font-medium text-ctp-subtext1 hover:bg-fg/[0.06]">
            {blocked ? "Entendido" : "Cancelar"}
          </button>
          {!blocked && (
            <button type="button" autoFocus onClick={onConfirm} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-ctp-red px-4 text-[12.5px] font-semibold text-white shadow-sm transition hover:brightness-110 active:scale-[0.97]">
              <Icon name="trash" className="size-4" />
              Eliminar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export { Chip };

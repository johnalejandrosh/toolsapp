"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { notify } from "@/components/os/events";
import { Icon } from "@/components/ui/icons";
import type { EmbedCheck } from "@/app/api/embed-check/route";
import { TABLEROS, type Tablero } from "@/data/tableros";

// ── Tableros propios (guardados en este navegador) ───────────────────────
const STORAGE_KEY = "tableros";
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const readRaw = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? "[]";
  } catch {
    return "[]";
  }
};

function useCustomBoards(): Tablero[] {
  const raw = useSyncExternalStore(subscribe, readRaw, () => "[]");
  return useMemo(() => {
    try {
      const list = JSON.parse(raw);
      return Array.isArray(list) ? (list as Tablero[]) : [];
    } catch {
      return [];
    }
  }, [raw]);
}

function saveCustomBoards(list: Tablero[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {}
  listeners.forEach((l) => l());
}

/** Convierte URLs de compartir conocidas a su versión embebible. */
function toEmbedUrl(raw: string): string {
  const url = new URL(raw.trim());
  // Looker Studio: /reporting/… → /embed/reporting/…
  if (/(^|\.)lookerstudio\.google\.com$|(^|\.)datastudio\.google\.com$/.test(url.hostname) && url.pathname.startsWith("/reporting/")) {
    url.pathname = `/embed${url.pathname}`;
  }
  return url.toString();
}

/** Pregunta al servidor si el sitio permite mostrarse en un iframe (con caché por URL). */
const checks = new Map<string, Promise<EmbedCheck>>();
function checkEmbeddable(url: string): Promise<EmbedCheck> {
  let p = checks.get(url);
  if (!p) {
    const q = new URLSearchParams({ url, origin: window.location.origin });
    p = fetch(`/api/embed-check?${q}`)
      .then((r) => r.json() as Promise<EmbedCheck>)
      .catch(() => ({ embeddable: null }));
    checks.set(url, p);
  }
  return p;
}

function openInWindow(url: string, name: string) {
  const w = Math.min(1400, screen.availWidth - 80);
  const h = Math.min(900, screen.availHeight - 80);
  window.open(url, `tablero-${name}`, `popup,width=${w},height=${h},left=${(screen.availWidth - w) / 2},top=${(screen.availHeight - h) / 2}`);
}

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

/** Color estable por nombre para la portada de cada tablero. */
function hueOf(text: string) {
  let h = 0;
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

// ── App ──────────────────────────────────────────────────────────────────
export function TablerosApp() {
  const custom = useCustomBoards();
  const boards = useMemo(() => [...TABLEROS.map((t) => ({ ...t, fixed: true })), ...custom.map((t) => ({ ...t, fixed: false }))], [custom]);
  const [openId, setOpenId] = useState<string | null>(null);
  // Los tableros visitados quedan montados (ocultos) para no recargarlos al volver
  const [visited, setVisited] = useState<string[]>([]);
  const [editing, setEditing] = useState<Tablero | "new" | null>(null);

  const open = (id: string) => {
    setOpenId(id);
    setVisited((v) => (v.includes(id) ? v : [...v, id]));
  };

  const remove = (id: string) => {
    saveCustomBoards(custom.filter((b) => b.id !== id));
    setVisited((v) => v.filter((x) => x !== id));
    if (openId === id) setOpenId(null);
    notify("Tablero eliminado");
  };

  const current = boards.find((b) => b.id === openId) ?? null;

  return (
    <div className="absolute inset-0 flex flex-col">
      {current && <BoardBar board={current} fixed={current.fixed} onBack={() => setOpenId(null)} onRemove={() => remove(current.id)} />}

      <div className="relative min-h-0 flex-1">
        {visited.map((id) => {
          const b = boards.find((x) => x.id === id);
          return b ? <BoardFrame key={b.id + b.url} board={b} visible={openId === b.id} /> : null;
        })}

        {!current && (
          <Gallery
            boards={boards}
            onOpen={open}
            onAdd={() => setEditing("new")}
            onEdit={(b) => setEditing(b)}
            onRemove={remove}
          />
        )}
      </div>

      {editing && (
        <BoardForm
          initial={editing === "new" ? null : editing}
          onCancel={() => setEditing(null)}
          onSave={(b) => {
            const exists = custom.some((x) => x.id === b.id);
            saveCustomBoards(exists ? custom.map((x) => (x.id === b.id ? b : x)) : [...custom, b]);
            setVisited((v) => v.filter((x) => x !== b.id));
            setEditing(null);
            notify(exists ? "Tablero actualizado" : "Tablero agregado");
            if (!exists) open(b.id);
          }}
        />
      )}
    </div>
  );
}

function Gallery({
  boards,
  onOpen,
  onAdd,
  onEdit,
  onRemove,
}: {
  boards: (Tablero & { fixed: boolean })[];
  onOpen: (id: string) => void;
  onAdd: () => void;
  onEdit: (b: Tablero) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <div className="absolute inset-0 animate-fade overflow-auto">
      <div className="mx-auto max-w-5xl px-6 py-7">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Tableros</h1>
            <p className="mt-0.5 text-[13px] text-ctp-overlay1">
              {boards.length ? `${boards.length} ${boards.length === 1 ? "tablero" : "tableros"} · click para abrir` : "Tus dashboards embebidos, a un click"}
            </p>
          </div>
          <button
            type="button"
            onClick={onAdd}
            className="flex h-9 items-center gap-1.5 rounded-full bg-accent pr-4 pl-3 text-[13px] font-medium text-white transition hover:brightness-110 active:scale-95"
          >
            <Icon name="plus" className="size-4" strokeWidth={2.2} />
            Agregar
          </button>
        </div>

        {boards.length === 0 ? (
          <button
            type="button"
            onClick={onAdd}
            className="flex w-full flex-col items-center rounded-3xl border-2 border-dashed border-fg/[0.1] px-6 py-16 text-center transition-colors hover:border-accent/50 hover:bg-accent/[0.03]"
          >
            <span className="grid size-14 place-items-center rounded-2xl bg-accent/10 text-accent">
              <Icon name="chart" className="size-7" />
            </span>
            <p className="mt-4 text-[15px] font-medium">Agrega tu primer tablero</p>
            <p className="mt-1 max-w-sm text-[13px] text-ctp-overlay1">Pega la URL de un dashboard (Power BI, Looker Studio, Grafana, Metabase…) y se mostrará aquí embebido.</p>
          </button>
        ) : (
          <div className="grid grid-cols-1 gap-4 @md:grid-cols-2 @3xl:grid-cols-3">
            {boards.map((b, i) => {
              const hue = hueOf(b.name);
              return (
                <div key={b.id} className="group relative animate-rise" style={{ animationDelay: `${i * 40}ms` }}>
                  <button
                    type="button"
                    onClick={() => onOpen(b.id)}
                    className="block w-full overflow-hidden rounded-2xl border border-[var(--win-line)] bg-ctp-base text-left transition-all duration-300 ease-out-expo hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-20px_rgb(0_0_0/0.45)]"
                  >
                    <div
                      className="relative h-28 overflow-hidden"
                      style={{ background: `linear-gradient(135deg, hsl(${hue} 70% 62%), hsl(${(hue + 40) % 360} 65% 48%))` }}
                    >
                      <BoardArt />
                      <span className="absolute bottom-3 left-4 grid size-10 place-items-center rounded-xl bg-white/90 text-lg font-semibold shadow-sm" style={{ color: `hsl(${hue} 60% 38%)` }}>
                        {b.name.trim().charAt(0).toUpperCase() || "T"}
                      </span>
                    </div>
                    <div className="px-4 py-3">
                      <p className="truncate text-[14px] font-medium">{b.name}</p>
                      <p className="mt-0.5 truncate text-xs text-ctp-overlay1">{b.description || hostOf(b.url)}</p>
                    </div>
                  </button>
                  {!b.fixed && (
                    <div className="absolute top-2 right-2 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      <CardAction label="Editar" icon="pencil" onClick={() => onEdit(b)} />
                      <CardAction label="Eliminar" icon="trash" onClick={() => onRemove(b.id)} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/** Mini gráfico decorativo para las portadas. */
function BoardArt() {
  return (
    <svg viewBox="0 0 200 80" preserveAspectRatio="none" className="absolute inset-0 h-full w-full text-white/25" aria-hidden>
      <path d="M0 62 C30 55 40 30 70 36 S120 60 140 38 180 14 200 20 V80 H0z" fill="currentColor" />
      <path d="M0 70 C40 64 60 50 90 54 S150 70 200 48 V80 H0z" fill="currentColor" opacity="0.6" />
    </svg>
  );
}

function CardAction({ label, icon, onClick }: { label: string; icon: "pencil" | "trash"; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-8 place-items-center rounded-full bg-black/35 text-white backdrop-blur transition-colors hover:bg-black/55"
    >
      <Icon name={icon} className="size-4" />
    </button>
  );
}

function BoardBar({ board, fixed, onBack, onRemove }: { board: Tablero; fixed: boolean; onBack: () => void; onRemove: () => void }) {
  const reload = () => window.dispatchEvent(new CustomEvent("tableros:reload", { detail: board.id }));
  const btn = "grid size-8 place-items-center rounded-lg text-ctp-overlay1 transition-colors hover:bg-fg/[0.07] hover:text-ctp-text";
  return (
    <div className="flex h-11 shrink-0 items-center gap-2 border-b border-[var(--win-line)] bg-ctp-mantle px-2">
      <button type="button" onClick={onBack} className="flex h-8 items-center gap-1 rounded-lg pr-3 pl-1.5 text-[13px] font-medium transition-colors hover:bg-fg/[0.07]">
        <Icon name="back" className="size-4" strokeWidth={2} />
        Tableros
      </button>
      <span className="h-5 w-px bg-[var(--win-line)]" />
      <p className="min-w-0 truncate pl-1 text-[13px]">
        <span className="font-medium">{board.name}</span>
        <span className="ml-2 text-ctp-overlay1">{hostOf(board.url)}</span>
      </p>
      <div className="ml-auto flex items-center gap-0.5">
        <button type="button" aria-label="Recargar" title="Recargar" onClick={reload} className={btn}>
          <Icon name="reset" className="size-4" />
        </button>
        <a href={board.url} target="_blank" rel="noopener noreferrer" aria-label="Abrir en una pestaña nueva" title="Abrir en una pestaña nueva" className={btn}>
          <Icon name="external" className="size-4" />
        </a>
        {!fixed && (
          <button type="button" aria-label="Eliminar tablero" title="Eliminar tablero" onClick={onRemove} className={`${btn} hover:text-[#e5484d]`}>
            <Icon name="trash" className="size-4" />
          </button>
        )}
      </div>
    </div>
  );
}

function BoardFrame({ board, visible }: { board: Tablero; visible: boolean }) {
  const [nonce, setNonce] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  const [check, setCheck] = useState<EmbedCheck | null>(null);
  const [force, setForce] = useState(false);

  useEffect(() => {
    let alive = true;
    checkEmbeddable(board.url).then((c) => alive && setCheck(c));
    return () => {
      alive = false;
    };
  }, [board.url]);

  const blocked = check?.embeddable === false && !force;

  useEffect(() => {
    const onReload = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== board.id) return;
      setLoaded(false);
      setSlow(false);
      setNonce((n) => n + 1);
    };
    window.addEventListener("tableros:reload", onReload);
    return () => window.removeEventListener("tableros:reload", onReload);
  }, [board.id]);

  useEffect(() => {
    if (loaded || !check || blocked) return;
    const t = window.setTimeout(() => setSlow(true), 8000);
    return () => window.clearTimeout(t);
  }, [loaded, nonce, check, blocked]);

  if (blocked) {
    return (
      <div className={visible ? "absolute inset-0 grid animate-fade place-items-center bg-ctp-base p-6" : "hidden"}>
        <div className="flex max-w-md flex-col items-center text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-[#e5484d]/10 text-[#e5484d]">
            <Icon name="lock" className="size-7" />
          </span>
          <p className="mt-4 text-[15px] font-medium">{hostOf(board.url)} no permite mostrarse aquí</p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-ctp-overlay1">
            {check?.reason}. Es una protección del propio sitio y el navegador la respeta: ábrelo aparte, o usa su URL de “insertar” / “publicar en la web” si la tiene.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => openInWindow(board.url, board.id)}
              className="flex h-9 items-center gap-1.5 rounded-full bg-accent px-4 text-[13px] font-medium text-white transition hover:brightness-110 active:scale-95"
            >
              <Icon name="window" className="size-4" />
              Abrir en ventana aparte
            </button>
            <a
              href={board.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-9 items-center gap-1.5 rounded-full bg-fg/[0.07] px-4 text-[13px] font-medium transition hover:bg-fg/[0.12]"
            >
              <Icon name="external" className="size-4" />
              Pestaña nueva
            </a>
          </div>
          <button type="button" onClick={() => setForce(true)} className="mt-3 text-xs text-ctp-overlay1 underline-offset-2 hover:text-ctp-text hover:underline">
            Intentar embeberlo de todos modos
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={visible ? "absolute inset-0 bg-ctp-base" : "hidden"}>
      {check && <iframe
        key={nonce}
        src={board.url}
        title={board.name}
        onLoad={() => setLoaded(true)}
        allow="fullscreen; clipboard-read; clipboard-write"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        className={`absolute inset-0 h-full w-full border-0 transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"}`}
      />}
      {!loaded && (
        <div className="absolute inset-0 grid animate-fade place-items-center">
          <div className="flex max-w-xs flex-col items-center text-center">
            <span className="size-7 animate-spin rounded-full border-2 border-fg/10 border-t-accent" />
            <p className="mt-3 text-[13px] text-ctp-overlay1">{check ? `Cargando ${board.name}…` : "Comprobando el sitio…"}</p>
            {slow && (
              <p className="mt-3 animate-fade text-xs leading-relaxed text-ctp-overlay1">
                ¿No carga? Algunos sitios no permiten mostrarse dentro de otra página: usa su URL de “insertar” o{" "}
                <a href={board.url} target="_blank" rel="noopener noreferrer" className="font-medium text-accent hover:underline">
                  ábrelo en una pestaña
                </a>
                .
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function BoardForm({ initial, onCancel, onSave }: { initial: Tablero | null; onCancel: () => void; onSave: (b: Tablero) => void }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [url, setUrl] = useState(initial?.url ?? "");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  // URL que ya se avisó que no se puede embeber: un segundo click la guarda igual
  const [warned, setWarned] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError("Ponle un nombre");
    let embed: string;
    try {
      embed = toEmbedUrl(url);
      if (!/^https?:$/.test(new URL(embed).protocol)) throw new Error();
    } catch {
      return setError("La URL debe empezar por https://");
    }
    if (warned !== embed) {
      setChecking(true);
      const c = await checkEmbeddable(embed);
      setChecking(false);
      if (c.embeddable === false) {
        setWarned(embed);
        return setError(`${hostOf(embed)} no permite mostrarse dentro de otra página. Usa su URL de “insertar”, o agrégalo igual y lo abrirás en una ventana aparte.`);
      }
    }
    onSave({ id: initial?.id ?? `t-${Date.now().toString(36)}`, name: name.trim(), url: embed });
  };
  const isWarned = warned !== null && (() => {
    try {
      return warned === toEmbedUrl(url);
    } catch {
      return false;
    }
  })();

  const input = "h-10 w-full rounded-xl border border-fg/[0.1] bg-ctp-base px-3 text-[13.5px] outline-none transition-colors focus:border-accent";

  return (
    <div className="absolute inset-0 z-20 grid animate-fade place-items-center bg-black/30 p-4 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <form onSubmit={submit} onKeyDown={(e) => e.key === "Escape" && onCancel()} className="glass-strong w-full max-w-md animate-pop rounded-3xl p-5">
        <h2 className="text-base font-semibold">{initial ? "Editar tablero" : "Nuevo tablero"}</h2>
        <label className="mt-4 block text-xs font-medium text-ctp-overlay1">
          Nombre
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Ventas 2026" className={`${input} mt-1.5 text-ctp-text`} />
        </label>
        <label className="mt-3 block text-xs font-medium text-ctp-overlay1">
          URL del tablero
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://app.powerbi.com/view?r=…" className={`${input} mt-1.5 font-mono text-[12.5px] text-ctp-text`} />
        </label>
        <p className="mt-2 text-[11.5px] leading-relaxed text-ctp-overlay1">Usa la URL de “insertar” o “publicar en la web”: muchos servicios bloquean su URL normal dentro de un iframe.</p>
        {error && <p className="mt-2 text-xs font-medium text-[#e5484d]">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="h-9 rounded-full px-4 text-[13px] font-medium transition-colors hover:bg-fg/[0.07]">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={checking}
            className="h-9 rounded-full bg-accent px-4 text-[13px] font-medium text-white transition hover:brightness-110 active:scale-95 disabled:opacity-60"
          >
            {checking ? "Comprobando…" : isWarned ? "Agregar igual" : initial ? "Guardar" : "Agregar"}
          </button>
        </div>
      </form>
    </div>
  );
}

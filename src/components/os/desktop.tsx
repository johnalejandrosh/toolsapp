"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/ui/icons";
import { AppIcon } from "./app-icon";
import { AppsBox } from "./apps-box";
import { APP_MAP, AppBody } from "./apps";
import { BootScreen } from "./boot-screen";
import { notify, NOTIFY_EVENT, OPEN_APP_EVENT } from "./events";
import { Launcher } from "./launcher";
import { Logo } from "./logo";
import { setWallpaperFromFile, useCustomWallpaper, usePref, wallpaperProps } from "./prefs";
import { Shelf, SHELF_SPACE } from "./shelf";
import { useNow, type Popover } from "./status";
import type { OsData } from "./types";
import { useMobile } from "./use-mobile";
import { versionHref } from "./versions";
import { geometry, snapRect, Window, type Snap, type WinState } from "./window";

const STORAGE_KEY = "os-windows";
const EXPOSE_TOP = 72;

type Area = { w: number; h: number };
type Overview = null | "windows" | "apps";

function estimateArea(): Area {
  const mobile = window.innerWidth < 768;
  return { w: window.innerWidth, h: window.innerHeight - (mobile ? SHELF_SPACE.mobile : SHELF_SPACE.desktop) };
}

const overlap = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** Coloca una ventana nueva donde menos tape a las visibles (y lo más centrada posible). */
function placeNew(id: string, others: WinState[], area: Area, z: number): WinState {
  const app = APP_MAP[id];
  const w = Math.min(app.size.w, area.w - 40);
  const h = Math.min(app.size.h, area.h - 24);
  const rects = others.filter((o) => !o.min && !o.closing).map((o) => geometry(o, area, false));
  const cx = (area.w - w) / 2;
  const cy = (area.h - h) / 2;
  let best = { x: Math.max(12, Math.round(cx)), y: Math.max(12, Math.round(cy)), score: Infinity };
  for (let y = 12; y <= Math.max(12, area.h - h - 4); y += 24) {
    for (let x = 12; x <= Math.max(12, area.w - w - 12); x += 24) {
      const covered = rects.reduce((sum, r) => sum + overlap({ x, y, w, h }, r), 0);
      const score = covered + Math.hypot(x - cx, y - cy) * 40;
      if (score < best.score) best = { x, y, score };
    }
  }
  return { id, x: best.x, y: best.y, w, h, z, min: false, max: false, tile: null };
}

/** Cuadrícula para N elementos dentro de una región. */
function gridFor(n: number, region: { x: number; y: number; w: number; h: number }) {
  const cols = Math.max(1, Math.ceil(Math.sqrt((n * region.w) / region.h / 1.4)));
  const rows = Math.ceil(n / cols);
  return { cols, rows, cellW: region.w / cols, cellH: region.h / rows };
}

function loadWindows(): WinState[] {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as WinState[] | null;
    if (Array.isArray(saved)) return saved.filter((w) => APP_MAP[w.id]).map((w) => ({ ...w, closing: false }));
  } catch {}
  return [placeNew("bienvenida", [], estimateArea(), 1)];
}

function initialState(): { wins: WinState[]; active: string | null } {
  let wins = loadWindows();
  const hash = window.location.hash.slice(1);
  if (APP_MAP[hash]) {
    const z = Math.max(0, ...wins.map((w) => w.z)) + 1;
    wins = wins.some((w) => w.id === hash)
      ? wins.map((w) => (w.id === hash ? { ...w, min: false, z } : w))
      : [...wins, placeNew(hash, wins, estimateArea(), z)];
  }
  const top = [...wins].filter((w) => !w.min).sort((a, b) => b.z - a.z)[0];
  return { wins, active: top?.id ?? null };
}

export default function Desktop({ data }: { data: OsData }) {
  const mobile = useMobile();
  const wallpaper = usePref("wallpaper");
  const custom = useCustomWallpaper();
  const theme = usePref("theme");

  const [init] = useState(initialState);
  const [wins, setWins] = useState<WinState[]>(init.wins);
  const [active, setActive] = useState<string | null>(init.active);
  const [area, setArea] = useState(estimateArea);
  const [overview, setOverview] = useState<Overview>(null);
  const [query, setQuery] = useState("");
  const [popover, setPopover] = useState<Popover>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [snap, setSnap] = useState<Snap | null>(null);
  const [dropping, setDropping] = useState(false);
  const [toast, setToast] = useState<{ text: string; id: number } | null>(null);
  const [power, setPower] = useState<"on" | "booting" | "off">(() => {
    try {
      return sessionStorage.getItem("booted") ? "on" : "booting";
    } catch {
      return "on";
    }
  });

  const areaRef = useRef<HTMLDivElement>(null);
  const areaSize = useRef(area);
  const winsRef = useRef(wins);
  const zRef = useRef(Math.max(1, ...init.wins.map((w) => w.z)));

  useEffect(() => {
    winsRef.current = wins;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(wins.filter((w) => !w.closing)));
    } catch {}
  }, [wins]);

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const size = { w: Math.round(entry.contentRect.width), h: Math.round(entry.contentRect.height) };
      areaSize.current = size;
      setArea(size);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (window.location.hash) history.replaceState(null, "", window.location.pathname);
  }, []);

  useEffect(() => {
    if (power !== "booting") return;
    const t = setTimeout(() => {
      setPower("on");
      try {
        sessionStorage.setItem("booted", "1");
      } catch {}
    }, 1400);
    return () => clearTimeout(t);
  }, [power]);

  const topmost = (ws: WinState[], except?: string) =>
    [...ws].filter((w) => w.id !== except && !w.min && !w.closing).sort((a, b) => b.z - a.z)[0]?.id ?? null;

  const closeOverlays = () => {
    setOverview(null);
    setQuery("");
    setPopover(null);
    setMenu(null);
  };

  const open = useCallback((id: string) => {
    if (!APP_MAP[id]) return;
    const z = ++zRef.current;
    const ws = winsRef.current;
    const existing = ws.find((w) => w.id === id);
    const next = existing
      ? ws.map((w) => (w.id === id ? { ...w, min: false, closing: false, z } : w))
      : [...ws, placeNew(id, ws, areaSize.current, z)];
    setWins(next);
    setActive(id);
    setOverview(null);
    setQuery("");
    setPopover(null);
    setMenu(null);
  }, []);

  const focus = (id: string) => {
    if (active === id) return;
    const z = ++zRef.current;
    setWins((ws) => ws.map((w) => (w.id === id ? { ...w, z } : w)));
    setActive(id);
  };

  const close = (id: string) => {
    const next = wins.map((w) => (w.id === id ? { ...w, closing: true } : w));
    setWins(next);
    setActive(topmost(next, id));
    window.setTimeout(() => setWins((ws) => ws.filter((w) => !(w.id === id && w.closing))), 170);
  };

  const minimize = (id: string) => {
    const next = wins.map((w) => (w.id === id ? { ...w, min: true } : w));
    setWins(next);
    setActive(topmost(next, id));
  };

  const update = (id: string, patch: Partial<WinState>) => setWins((ws) => ws.map((w) => (w.id === id ? { ...w, ...patch } : w)));
  const toggleMax = (id: string) => setWins((ws) => ws.map((w) => (w.id === id ? { ...w, max: !(w.max || w.tile), tile: null } : w)));

  const closeAll = () => {
    setWins((ws) => ws.map((w) => ({ ...w, closing: true })));
    setActive(null);
    window.setTimeout(() => setWins((ws) => ws.filter((w) => !w.closing)), 170);
  };

  /** Reparte las ventanas visibles en una cuadrícula sin solaparse. */
  const arrange = () => {
    const visible = wins.filter((w) => !w.min && !w.closing);
    if (!visible.length) return notify("No hay ventanas abiertas");
    const gap = 8;
    const { cols, cellW, cellH } = gridFor(visible.length, { x: 0, y: 0, w: area.w, h: area.h });
    const pos = new Map(
      visible.map((w, i) => [
        w.id,
        {
          x: Math.round((i % cols) * cellW + gap),
          y: Math.round(Math.floor(i / cols) * cellH + gap),
          w: Math.round(cellW - gap * 2),
          h: Math.round(cellH - gap * 2),
          max: false,
          tile: null,
        },
      ]),
    );
    setWins((ws) => ws.map((w) => (pos.has(w.id) ? { ...w, ...pos.get(w.id)! } : w)));
    setMenu(null);
    setPopover(null);
  };

  const onDockApp = (id: string) => {
    const w = wins.find((x) => x.id === id && !x.closing);
    if (!w) return open(id);
    if (active === id && !w.min && !overview) return minimize(id);
    open(id);
  };

  const toggleOverview = (mode: "windows" | "apps") => {
    setOverview((o) => (o === mode ? null : mode));
    setQuery("");
    setPopover(null);
    setMenu(null);
  };

  // Eventos globales y atajos
  useEffect(() => {
    const onOpen = (e: Event) => open((e as CustomEvent<string>).detail);
    const onNotify = (e: Event) => {
      const id = Date.now();
      setToast({ text: (e as CustomEvent<string>).detail, id });
      window.setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 2600);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOverview((o) => (o === "apps" ? null : "apps"));
        setQuery("");
        setPopover(null);
      } else if (e.ctrlKey && e.altKey && e.code === "KeyW") {
        e.preventDefault();
        setOverview((o) => (o === "windows" ? null : "windows"));
        setQuery("");
        setPopover(null);
      } else if (e.ctrlKey && e.altKey && e.code === "KeyT") {
        e.preventDefault();
        open("terminal");
      } else if (e.key === "Escape") {
        setOverview(null);
        setQuery("");
        setPopover(null);
        setMenu(null);
      }
    };
    window.addEventListener(OPEN_APP_EVENT, onOpen);
    window.addEventListener(NOTIFY_EVENT, onNotify);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(OPEN_APP_EVENT, onOpen);
      window.removeEventListener(NOTIFY_EVENT, onNotify);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // ── Vista de ventanas (miniaturas vivas) ──────────────────────────────
  const listed = wins.filter((w) => !w.closing);
  const showWindows = overview === "windows" && listed.length > 0;
  const expose = new Map<string, { tx: number; ty: number; s: number; label: { x: number; y: number; w: number } }>();
  if (showWindows) {
    const region = { x: 32, y: EXPOSE_TOP, w: area.w - 64, h: area.h - EXPOSE_TOP - 16 };
    const { cols, rows, cellW, cellH } = gridFor(listed.length, region);
    listed.forEach((w, i) => {
      const g = geometry(w, area, mobile);
      const row = Math.floor(i / cols);
      const inRow = row === rows - 1 ? listed.length - row * cols : cols;
      const s = Math.min((cellW - 36) / g.w, (cellH - 56) / g.h, 1);
      const tw = g.w * s;
      const th = g.h * s;
      const x = region.x + ((cols - inRow) * cellW) / 2 + (i % cols) * cellW + (cellW - tw) / 2;
      const y = region.y + row * cellH + (cellH - 30 - th) / 2;
      expose.set(w.id, { tx: x - g.x, ty: y - g.y, s, label: { x, y: y + th + 10, w: tw } });
    });
  }

  const onPower = (mode: "off" | "restart") => {
    closeOverlays();
    setPower(mode === "off" ? "off" : "booting");
  };

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDropping(false);
    const file = [...e.dataTransfer.files].find((f) => f.type.startsWith("image/"));
    if (!file) return notify("Suelta un archivo de imagen");
    notify((await setWallpaperFromFile(file)) ? "Fondo de escritorio actualizado" : "La imagen es demasiado grande");
  };

  const wp = wallpaperProps(wallpaper, custom);
  const visibleCount = listed.length;

  return (
    <div
      className={`${wp.className} wallpaper-grain fixed inset-0 overflow-clip font-sans select-none`}
      style={wp.style}
      onMouseDown={() => {
        if (popover) setPopover(null);
        if (menu) setMenu(null);
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDropping(true);
      }}
      onDragLeave={(e) => !e.relatedTarget && setDropping(false)}
      onDrop={onDrop}
    >
      {theme === "dark" && <div className="pointer-events-none absolute inset-0 bg-black/35" />}

      <Shelf
        wins={wins}
        active={active}
        mobile={mobile}
        overview={overview}
        popover={popover}
        setPopover={(p) => {
          setPopover(p);
          setMenu(null);
        }}
        onApp={onDockApp}
        onLauncher={() => toggleOverview("apps")}
        onWindows={() => (listed.length ? toggleOverview("windows") : notify("No hay ventanas abiertas"))}
        onOpenSettings={() => open("configuracion")}
        onCloseAll={closeAll}
        onArrange={arrange}
        onPower={onPower}
      />

      {/* Área de trabajo */}
      <div
        ref={areaRef}
        className="absolute overflow-clip"
        style={{
          top: 0,
          left: 0,
          right: 0,
          bottom: mobile ? SHELF_SPACE.mobile : SHELF_SPACE.desktop,
          zIndex: showWindows ? 860 : undefined,
        }}
        onMouseDown={(e) => showWindows && e.target === e.currentTarget && closeOverlays()}
        onContextMenu={(e) => {
          if (e.target !== e.currentTarget || overview) return;
          e.preventDefault();
          setPopover(null);
          setMenu({ x: e.clientX, y: e.clientY });
        }}
      >
        {snap && (
          <div
            className="pointer-events-none absolute z-[700] animate-fade rounded-[14px] bg-accent/15 ring-2 ring-accent/60 backdrop-blur-sm transition-all duration-200 ease-out-expo"
            style={(({ x, y, w, h }) => ({ left: x, top: y, width: w, height: h }))(snapRect(snap, area))}
          />
        )}

        {!mobile && <AppsBox wins={wins} onOpen={open} />}

        {wins.map((w) => (
          <Window
            key={w.id}
            win={w}
            app={APP_MAP[w.id]}
            active={active === w.id}
            area={area}
            mobile={mobile}
            onFocus={() => !showWindows && focus(w.id)}
            onUpdate={(patch) => update(w.id, patch)}
            onClose={() => close(w.id)}
            onMinimize={() => minimize(w.id)}
            onToggleMax={() => toggleMax(w.id)}
            onSnapPreview={setSnap}
            expose={expose.get(w.id) ?? null}
            onPick={() => open(w.id)}
          >
            <AppBody id={w.id} data={data} />
          </Window>
        ))}

        {/* Etiquetas de la vista de ventanas */}
        {showWindows &&
          listed.map((w) => {
            const e = expose.get(w.id)!;
            const app = APP_MAP[w.id];
            return (
              <div
                key={`label-${w.id}`}
                className="pointer-events-none absolute z-[99999] flex animate-fade justify-center"
                style={{ left: e.label.x, top: e.label.y, width: e.label.w }}
              >
                <span className="glass-strong pointer-events-auto flex max-w-full items-center gap-2 rounded-full py-1 pr-1 pl-1 text-xs font-medium">
                  <AppIcon icon={app.icon} color={app.color} size={20} />
                  <span className="truncate">{app.name}</span>
                  {w.min && <span className="text-ctp-overlay1">· minimizada</span>}
                  <button
                    type="button"
                    aria-label={`Cerrar ${app.name}`}
                    onClick={() => close(w.id)}
                    className="grid size-5 place-items-center rounded-full bg-fg/[0.08] transition hover:bg-[#e5484d] hover:text-white"
                  >
                    <Icon name="x" className="size-3" strokeWidth={2.6} />
                  </button>
                </span>
              </div>
            );
          })}

        {visibleCount === 0 && !overview && <EmptyDesktop onStart={() => toggleOverview("apps")} />}
      </div>

      {overview === "apps" && (
        <Launcher
          data={data}
          mobile={mobile}
          query={query}
          setQuery={setQuery}
          wins={wins}
          onShowWindows={() => toggleOverview("windows")}
          onOpen={open}
          onClose={closeOverlays}
        />
      )}

      {/* Vista de ventanas: fondo desenfocado + indicación arriba */}
      {overview === "windows" && (
        <>
          <div className="fixed inset-0 z-[850] animate-fade bg-black/35 backdrop-blur-xl" onMouseDown={closeOverlays} />
          <div className="pointer-events-none fixed inset-x-0 top-5 z-[870] flex justify-center">
            <div className="glass pointer-events-auto flex animate-drop items-center gap-1 rounded-full py-1 pr-1 pl-4 text-[13px]">
              <span className="font-medium">Ventanas</span>
              <span className="mr-2 text-ctp-overlay1">· clic para ir · Esc para salir</span>
              <button type="button" onClick={arrange} className="h-7 rounded-full bg-fg/[0.07] px-3 text-xs font-medium transition-colors hover:bg-fg/[0.12]">
                Organizar
              </button>
              <button type="button" onClick={() => toggleOverview("apps")} className="h-7 rounded-full bg-accent px-3 text-xs font-medium text-white transition hover:brightness-110">
                Abrir app
              </button>
            </div>
          </div>
        </>
      )}

      {/* Menú contextual del escritorio */}
      {menu && (
        <DesktopMenu
          x={menu.x}
          y={menu.y}
          items={[
            { icon: "palette", label: "Cambiar fondo de escritorio…", run: () => open("configuracion") },
            { icon: "search", label: "Buscar…", run: () => toggleOverview("apps") },
            { icon: "layers", label: "Ver ventanas", run: () => toggleOverview("windows") },
            { icon: "grid", label: "Organizar ventanas", run: arrange },
            { icon: "terminal", label: "Abrir Terminal", run: () => open("terminal") },
            { icon: "sidebar", label: "Cambiar a versión web", run: () => window.location.assign(versionHref("web", active)) },
          ]}
          close={() => setMenu(null)}
        />
      )}

      {/* Soltar imagen como fondo */}
      {dropping && (
        <div className="pointer-events-none fixed inset-0 z-[1500] grid animate-fade place-items-center bg-black/30 backdrop-blur-sm">
          <div className="glass rounded-3xl px-10 py-8 text-center outline-2 outline-offset-8 outline-white/60 outline-dashed">
            <Icon name="download" className="mx-auto size-8" />
            <p className="mt-3 text-lg font-medium">Suelta la imagen para usarla como fondo</p>
          </div>
        </div>
      )}

      {toast && (
        <div key={toast.id} className="pointer-events-none fixed top-4 left-1/2 z-[960] -translate-x-1/2 animate-drop">
          <p className="glass-strong flex items-center gap-2 rounded-full py-2 pr-4 pl-2.5 text-[13px] font-medium">
            <span className="grid size-5 place-items-center rounded-full bg-accent text-white">
              <Icon name="check" className="size-3" strokeWidth={3} />
            </span>
            {toast.text}
          </p>
        </div>
      )}

      {power === "booting" && <BootScreen />}
      {power === "off" && (
        <button
          type="button"
          onClick={() => setPower("booting")}
          className="fixed inset-0 z-[2000] flex animate-fade flex-col items-center justify-center gap-4 bg-black text-white/60"
        >
          <span className="grid size-16 place-items-center rounded-full border border-white/20 transition hover:border-white/60 hover:text-white">
            <Icon name="power" className="size-7" strokeWidth={2} />
          </span>
          <span className="text-sm">Click para encender</span>
        </button>
      )}
    </div>
  );
}

function DesktopMenu({ x, y, items, close }: { x: number; y: number; items: { icon: IconName; label: string; run: () => void }[]; close: () => void }) {
  return (
    <div
      role="menu"
      onMouseDown={(e) => e.stopPropagation()}
      className="glass-strong fixed z-[950] w-64 animate-drop rounded-2xl p-1.5"
      style={{ left: Math.min(x, window.innerWidth - 270), top: Math.min(y, window.innerHeight - 240) }}
    >
      {items.map((it) => (
        <button
          key={it.label}
          type="button"
          role="menuitem"
          onClick={() => {
            close();
            it.run();
          }}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13px] transition-colors hover:bg-accent hover:text-white"
        >
          <Icon name={it.icon} className="size-4 opacity-80" />
          {it.label}
        </button>
      ))}
    </div>
  );
}

/** Escritorio sin ventanas: reloj grande y una invitación a empezar. */
function EmptyDesktop({ onStart }: { onStart: () => void }) {
  const now = useNow();
  return (
    <div className="pointer-events-none absolute inset-0 flex animate-fade flex-col items-center justify-center pb-[8vh] text-white [text-shadow:0_1px_24px_rgb(0_0_0/0.25)]">
      <p className="text-[clamp(64px,11vw,128px)] leading-none font-extralight tracking-[-0.04em] tabular-nums">
        {now.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" })}
      </p>
      <p className="mt-3 text-lg font-light tracking-tight text-white/85 first-letter:uppercase">
        {now.toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" })}
      </p>
      <button
        type="button"
        onClick={onStart}
        className="glass pointer-events-auto mt-10 flex items-center gap-2.5 rounded-full py-2 pr-2 pl-4 text-[13px] [text-shadow:none] transition-transform duration-300 ease-spring hover:scale-[1.03]"
      >
        <Logo size={16} />
        <span>Busca o abre una app</span>
        <kbd className="rounded-full bg-fg/[0.07] px-2 py-0.5 font-sans text-[11px] text-ctp-overlay1">⌘K</kbd>
      </button>
    </div>
  );
}

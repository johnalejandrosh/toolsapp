"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { AppIcon } from "@/components/os/app-icon";
import { APP_MAP, APPS, AppBody, type AppDef } from "@/components/os/apps";
import { notify, NOTIFY_EVENT, OPEN_APP_EVENT } from "@/components/os/events";
import { Launcher } from "@/components/os/launcher";
import { Logo } from "@/components/os/logo";
import { toggleTheme, usePref } from "@/components/os/prefs";
import { useNow } from "@/components/os/status";
import type { OsData } from "@/components/os/types";
import { useMobile } from "@/components/os/use-mobile";
import { versionHref } from "@/components/os/versions";
import { Icon, type IconName } from "@/components/ui/icons";

/** Vista de inicio del dashboard (no es una app del registro). */
const HOME = "inicio";
const SIDEBAR_KEY = "web-sidebar-collapsed";

/** Apps de sistema: van abajo en la barra lateral. */
const SYSTEM_APPS = new Set(["configuracion", "bienvenida"]);
const TOOLS = APPS.filter((a) => !SYSTEM_APPS.has(a.id));
const SYSTEM = APPS.filter((a) => SYSTEM_APPS.has(a.id));

// ── Ruta = hash de la URL (#terminal, #tableros…): enlazable y con "atrás" del navegador ──
const routeListeners = new Set<() => void>();
function subscribeRoute(fn: () => void) {
  routeListeners.add(fn);
  window.addEventListener("hashchange", fn);
  window.addEventListener("popstate", fn);
  return () => {
    routeListeners.delete(fn);
    window.removeEventListener("hashchange", fn);
    window.removeEventListener("popstate", fn);
  };
}
function readRoute() {
  const id = window.location.hash.slice(1);
  return APP_MAP[id] ? id : HOME;
}
function navigate(id: string) {
  if (readRoute() === id) return;
  if (id === HOME) {
    history.pushState(null, "", window.location.pathname + window.location.search);
    routeListeners.forEach((l) => l());
  } else {
    window.location.hash = id;
  }
}

export default function Dashboard({ data }: { data: OsData }) {
  const mobile = useMobile();
  const current = useSyncExternalStore(subscribeRoute, readRoute, () => HOME);
  const app = current === HOME ? null : APP_MAP[current];

  // Apps visitadas: siguen montadas (ocultas) para no perder su estado, p. ej. la VM de la Terminal.
  const [opened, setOpened] = useState<string[]>([]);
  if (app && !opened.includes(app.id)) setOpened([...opened, app.id]);

  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [drawer, setDrawer] = useState(false);
  const [search, setSearch] = useState(false);
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState<{ text: string; id: number } | null>(null);

  const open = useCallback((id: string) => {
    navigate(id);
    setDrawer(false);
    setSearch(false);
    setQuery("");
  }, []);

  const closeSearch = useCallback(() => {
    setSearch(false);
    setQuery("");
  }, []);

  /** Cierra la app (la desmonta) y vuelve al inicio. */
  const closeApp = (id: string) => {
    setOpened((o) => o.filter((x) => x !== id));
    if (current === id) navigate(HOME);
  };

  const toggleCollapsed = () =>
    setCollapsed((c) => {
      try {
        localStorage.setItem(SIDEBAR_KEY, c ? "0" : "1");
      } catch {}
      return !c;
    });

  useEffect(() => {
    document.title = app ? `${app.name} · toolbox web` : "toolbox web";
  }, [app]);

  // Eventos globales (las apps piden abrir otras o notificar) y atajos de teclado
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
        setSearch((s) => !s);
        setQuery("");
      } else if (e.ctrlKey && e.altKey && e.code === "KeyT") {
        e.preventDefault();
        open("terminal");
      } else if (e.key === "Escape") {
        setSearch(false);
        setDrawer(false);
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

  const nav = (compact: boolean) => (
    <SidebarNav
      current={current}
      opened={opened}
      compact={compact}
      onOpen={open}
      onSearch={() => {
        setDrawer(false);
        setSearch(true);
      }}
      onToggleCollapsed={mobile ? () => setDrawer(false) : toggleCollapsed}
    />
  );

  return (
    <div className="fixed inset-0 flex bg-ctp-mantle font-sans text-ctp-text">
      {/* Barra lateral (escritorio) */}
      <aside
        className={`hidden shrink-0 flex-col transition-[width] duration-300 ease-out-expo md:flex ${collapsed ? "w-[68px]" : "w-60"}`}
        aria-label="Navegación"
      >
        {nav(collapsed)}
      </aside>

      {/* Barra lateral (móvil): cajón */}
      {drawer && (
        <>
          <div className="fixed inset-0 z-[800] animate-fade bg-black/40 backdrop-blur-[2px] md:hidden" onClick={() => setDrawer(false)} />
          <aside className="fixed inset-y-0 left-0 z-[810] flex w-72 max-w-[85vw] animate-fade flex-col bg-ctp-mantle shadow-2xl md:hidden" aria-label="Navegación">
            {nav(false)}
          </aside>
        </>
      )}

      <div className="flex min-w-0 flex-1 flex-col md:py-2 md:pr-2">
        <main className="flex min-h-0 flex-1 flex-col overflow-hidden bg-ink md:rounded-2xl md:border md:border-[var(--win-line)] md:shadow-sm">
          <TopBar app={app} onMenu={() => setDrawer(true)} onSearch={() => setSearch(true)} onClose={app ? () => closeApp(app.id) : undefined} />

          <div className="relative min-h-0 flex-1">
            {current === HOME && <Home data={data} opened={opened} onOpen={open} onSearch={() => setSearch(true)} />}
            {opened.map((id) => (
              <section key={id} hidden={id !== current} aria-label={APP_MAP[id].name} className="@container absolute inset-0 overflow-auto select-text">
                <AppBody id={id} data={data} />
              </section>
            ))}
          </div>
        </main>
      </div>

      {search && (
        <Launcher data={data} mobile={mobile} query={query} setQuery={setQuery} wins={[]} onShowWindows={closeSearch} onOpen={open} onClose={closeSearch} />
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
    </div>
  );
}

// ── Barra lateral ───────────────────────────────────────────────────────
function SidebarNav({
  current,
  opened,
  compact,
  onOpen,
  onSearch,
  onToggleCollapsed,
}: {
  current: string;
  opened: string[];
  compact: boolean;
  onOpen: (id: string) => void;
  onSearch: () => void;
  onToggleCollapsed: () => void;
}) {
  const theme = usePref("theme");
  const appId = current === HOME ? null : current;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1 p-3">
      <div className={`mb-2 flex h-10 items-center ${compact ? "flex-col justify-center" : "gap-2.5 pl-1.5"}`}>
        {!compact && (
          <>
            <Logo size={22} className="shrink-0 text-ctp-text" />
            <span className="text-[15px] font-semibold tracking-tight">toolbox</span>
            <span className="rounded-md bg-accent/12 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-accent uppercase">web</span>
          </>
        )}
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-label={compact ? "Expandir barra lateral" : "Contraer barra lateral"}
          title={compact ? "Expandir" : "Contraer"}
          className={`grid size-8 place-items-center rounded-lg text-ctp-overlay1 transition-colors hover:bg-fg/[0.06] hover:text-ctp-text ${compact ? "" : "ml-auto"}`}
        >
          <Icon name="sidebar" className="size-[18px]" />
        </button>
      </div>

      <button
        type="button"
        onClick={onSearch}
        title="Buscar (⌘K)"
        className={`mb-3 flex h-9 items-center gap-2.5 rounded-xl border border-[var(--win-line)] bg-ctp-base text-[13px] text-ctp-overlay1 transition-colors hover:border-fg/20 hover:text-ctp-text ${
          compact ? "justify-center" : "px-3"
        }`}
      >
        <Icon name="search" className="size-4 shrink-0" />
        {!compact && (
          <>
            <span className="flex-1 text-left">Buscar…</span>
            <kbd className="rounded-md bg-fg/[0.06] px-1.5 py-0.5 font-sans text-[11px]">⌘K</kbd>
          </>
        )}
      </button>

      <NavItem compact={compact} active={current === HOME} label="Inicio" onClick={() => onOpen(HOME)} glyph={<Icon name="home" className="size-[18px]" />} />

      {!compact && <p className="mt-4 mb-1 px-3 text-[11px] font-medium tracking-wide text-ctp-overlay1 uppercase">Herramientas</p>}
      {compact && <div className="my-2 h-px bg-fg/[0.07]" />}
      <div className="flex flex-col gap-0.5">
        {TOOLS.map((a) => (
          <AppNavItem key={a.id} app={a} compact={compact} active={current === a.id} running={opened.includes(a.id)} onOpen={onOpen} />
        ))}
      </div>

      <div className="mt-auto flex flex-col gap-0.5 pt-4">
        {SYSTEM.map((a) => (
          <AppNavItem key={a.id} app={a} compact={compact} active={current === a.id} running={false} onOpen={onOpen} />
        ))}
        <div className="my-2 h-px bg-fg/[0.07]" />
        <NavItem
          compact={compact}
          label={theme === "dark" ? "Tema claro" : "Tema oscuro"}
          onClick={toggleTheme}
          glyph={<Icon name={theme === "dark" ? "sun" : "moon"} className="size-[18px]" />}
        />
        <NavItem
          compact={compact}
          label="Versión escritorio"
          href={versionHref("escritorio", appId)}
          glyph={<Icon name="window" className="size-[18px]" />}
        />
      </div>
    </div>
  );
}

function AppNavItem({ app, compact, active, running, onOpen }: { app: AppDef; compact: boolean; active: boolean; running: boolean; onOpen: (id: string) => void }) {
  return (
    <NavItem
      compact={compact}
      active={active}
      label={app.name}
      onClick={() => onOpen(app.id)}
      glyph={<AppIcon icon={app.icon} color={app.color} size={24} />}
      trailing={running && !active ? <span className="size-1.5 rounded-full bg-ctp-overlay0" title="Abierta" /> : null}
    />
  );
}

function NavItem({
  compact,
  active,
  label,
  glyph,
  trailing,
  onClick,
  href,
}: {
  compact: boolean;
  active?: boolean;
  label: string;
  glyph: React.ReactNode;
  trailing?: React.ReactNode;
  onClick?: () => void;
  href?: string;
}) {
  const className = `relative flex h-9 items-center gap-3 rounded-xl text-[13.5px] transition-colors ${compact ? "justify-center" : "px-2"} ${
    active ? "bg-accent/12 font-medium text-accent" : "text-ctp-subtext0 hover:bg-fg/[0.05] hover:text-ctp-text"
  }`;
  const body = (
    <>
      <span className="grid size-6 shrink-0 place-items-center">{glyph}</span>
      {!compact && <span className="min-w-0 flex-1 truncate text-left">{label}</span>}
      {!compact && trailing}
      {compact && trailing && <span className="absolute top-1.5 right-1.5">{trailing}</span>}
    </>
  );
  return href ? (
    <a href={href} title={compact ? label : undefined} aria-label={compact ? label : undefined} className={className}>
      {body}
    </a>
  ) : (
    <button
      type="button"
      onClick={onClick}
      title={compact ? label : undefined}
      aria-label={compact ? label : undefined}
      aria-current={active ? "page" : undefined}
      className={className}
    >
      {body}
    </button>
  );
}

// ── Barra superior ──────────────────────────────────────────────────────
function TopBar({ app, onMenu, onSearch, onClose }: { app: AppDef | null; onMenu: () => void; onSearch: () => void; onClose?: () => void }) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-[var(--win-line)] bg-ctp-mantle/60 px-3 md:px-4">
      <IconButton label="Menú" icon="menu" onClick={onMenu} className="md:hidden" />
      {app ? (
        <>
          <AppIcon icon={app.icon} color={app.color} size={28} />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[14px] leading-tight font-semibold tracking-[-0.01em]">{app.name}</h1>
            <p className="hidden truncate text-xs text-ctp-overlay1 sm:block">{app.description}</p>
          </div>
        </>
      ) : (
        <h1 className="min-w-0 flex-1 truncate text-[14px] font-semibold tracking-[-0.01em]">Inicio</h1>
      )}
      <div className="flex items-center gap-1">
        <IconButton label="Buscar (⌘K)" icon="search" onClick={onSearch} className="md:hidden" />
        <a
          href={versionHref("escritorio", app?.id)}
          title="Abrir en la versión escritorio"
          className="hidden h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium text-ctp-overlay1 transition-colors hover:bg-fg/[0.06] hover:text-ctp-text sm:flex"
        >
          <Icon name="window" className="size-4" />
          Escritorio
        </a>
        {onClose && <IconButton label="Cerrar app" icon="x" onClick={onClose} />}
      </div>
    </header>
  );
}

function IconButton({ label, icon, onClick, className = "" }: { label: string; icon: IconName; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`grid size-8 shrink-0 place-items-center rounded-lg text-ctp-overlay1 transition-colors hover:bg-fg/[0.06] hover:text-ctp-text ${className}`}
    >
      <Icon name={icon} className="size-[18px]" />
    </button>
  );
}

// ── Inicio ──────────────────────────────────────────────────────────────
function greeting(h: number) {
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
}

function Home({ data, opened, onOpen, onSearch }: { data: OsData; opened: string[]; onOpen: (id: string) => void; onSearch: () => void }) {
  const now = useNow(30_000);

  const copyInstall = () => {
    const cmd = `curl -fsSL ${window.location.origin}/tmux/install.sh | bash`;
    navigator.clipboard?.writeText(cmd);
    notify("Comando de instalación copiado");
  };

  const actions: { icon: IconName; title: string; text: string; run: () => void }[] = [
    { icon: "terminal", title: "Abrir Terminal", text: "Alpine Linux con tu tmux · Ctrl+Alt+T", run: () => onOpen("terminal") },
    { icon: "search", title: "Buscar", text: "Apps, atajos y comandos · ⌘K", run: onSearch },
    { icon: "download", title: "Copiar instalador", text: "Tu tmux en otra máquina con un comando", run: copyInstall },
  ];

  return (
    <div className="@container absolute inset-0 overflow-auto select-text">
      <div className="mx-auto max-w-5xl px-5 py-8 md:px-8 md:py-10">
        <header className="animate-rise">
          <p className="text-[13px] text-ctp-overlay1 first-letter:uppercase">
            {now.toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" })} · {data.host}
          </p>
          <h2 className="mt-1 text-[28px] font-semibold tracking-tight">{greeting(now.getHours())}</h2>
          <p className="mt-1 text-sm text-ctp-overlay1">Tus herramientas, en una sola página.</p>
        </header>

        <section className="mt-8">
          <h3 className="mb-3 text-[13px] font-semibold">Acciones rápidas</h3>
          <div className="grid gap-3 @2xl:grid-cols-3">
            {actions.map((a, i) => (
              <button
                key={a.title}
                type="button"
                onClick={a.run}
                style={{ animationDelay: `${60 + i * 40}ms` }}
                className="group flex animate-rise items-center gap-3 rounded-2xl border border-[var(--win-line)] bg-ctp-base p-4 text-left transition-all hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-md"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent/12 text-accent">
                  <Icon name={a.icon} className="size-[18px]" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-medium">{a.title}</span>
                  <span className="block truncate text-xs text-ctp-overlay1">{a.text}</span>
                </span>
              </button>
            ))}
          </div>
        </section>

        {opened.length > 0 && (
          <section className="mt-8">
            <h3 className="mb-3 text-[13px] font-semibold">Abiertas en esta sesión</h3>
            <div className="flex flex-wrap gap-2">
              {opened.map((id) => {
                const a = APP_MAP[id];
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onOpen(id)}
                    className="flex items-center gap-2 rounded-full border border-[var(--win-line)] bg-ctp-base py-1 pr-3.5 pl-1 text-[13px] transition-colors hover:border-accent/40"
                  >
                    <AppIcon icon={a.icon} color={a.color} size={24} />
                    {a.name}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <section className="mt-8">
          <h3 className="mb-3 text-[13px] font-semibold">Aplicaciones</h3>
          <div className="grid gap-3 @xl:grid-cols-2 @4xl:grid-cols-3">
            {APPS.map((a, i) => (
              <button
                key={a.id}
                type="button"
                onClick={() => onOpen(a.id)}
                style={{ animationDelay: `${120 + i * 35}ms` }}
                className="group flex animate-rise flex-col items-start gap-3 rounded-2xl border border-[var(--win-line)] bg-ctp-base p-4 text-left transition-all hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-md"
              >
                <div className="flex w-full items-center gap-3">
                  <AppIcon icon={a.icon} color={a.color} size={40} />
                  <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{a.name}</span>
                  <Icon name="chevron" className="size-4 text-ctp-overlay0 transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
                </div>
                <p className="line-clamp-2 text-[12.5px] leading-relaxed text-ctp-overlay1">{a.description}</p>
              </button>
            ))}
          </div>
        </section>

        <p className="mt-10 text-center text-xs text-ctp-overlay1">
          ¿Prefieres ventanas?{" "}
          <a href={versionHref("escritorio")} className="font-medium text-accent hover:underline">
            Cambia a la versión escritorio
          </a>
        </p>
      </div>
    </div>
  );
}

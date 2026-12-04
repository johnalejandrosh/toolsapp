"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/ui/icons";
import { KeyCombo } from "@/components/ui/kbd";
import { bindings, cliCommands } from "@/data/tmux";
import { AppIcon } from "./app-icon";
import { APPS, type AppDef } from "./apps";
import { FOCUS_BINDING_EVENT, notify } from "./events";
import type { OsData } from "./types";
import type { WinState } from "./window";

type Result = {
  id: string;
  group: string;
  title: string;
  subtitle?: string;
  icon?: IconName;
  app?: AppDef;
  keys?: { prefix: boolean; keys: string[] };
  haystack: string;
  run: () => void;
};

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

type Props = {
  data: OsData;
  mobile: boolean;
  query: string;
  setQuery: (q: string) => void;
  /** Ventanas abiertas, para saltar a ellas desde el inicio. */
  wins: WinState[];
  onShowWindows: () => void;
  onOpen: (id: string) => void;
  onClose: () => void;
};

/** Inicio: panel flotante con búsqueda global, aplicaciones y ventanas abiertas. */
export function Launcher({ data, mobile, query, setQuery, wins, onShowWindows, onOpen, onClose }: Props) {
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const entries = useMemo<Result[]>(() => {
    const copy = (text: string, msg: string) => {
      navigator.clipboard?.writeText(text);
      notify(msg);
      onClose();
    };
    const origin = window.location.origin;
    return [
      ...APPS.map<Result>((a) => ({
        id: `app-${a.id}`,
        group: "Aplicaciones",
        title: a.name,
        subtitle: a.description,
        app: a,
        haystack: `${a.name} ${a.description} ${a.keywords}`,
        run: () => onOpen(a.id),
      })),
      ...bindings.map<Result>((b) => ({
        id: `bind-${b.id}`,
        group: "Atajos de tmux",
        title: b.action,
        subtitle: b.command,
        icon: "keyboard",
        keys: { prefix: b.prefix, keys: b.keys },
        haystack: `tmux ${b.action} ${b.command} ${b.keys.join(" ")} ${b.category}`,
        run: () => {
          onOpen("atajos");
          window.setTimeout(() => window.dispatchEvent(new CustomEvent(FOCUS_BINDING_EVENT, { detail: b.id })), 380);
        },
      })),
      ...cliCommands.map<Result>((c) => ({
        id: `cli-${c.command}`,
        group: "Copiar comando",
        title: c.command,
        subtitle: c.description,
        icon: "copy",
        haystack: `${c.command} ${c.description}`,
        run: () => copy(c.command, "Comando copiado al portapapeles"),
      })),
      {
        id: "copy-install",
        group: "Copiar comando",
        title: `curl -fsSL ${origin}/tmux/install.sh | bash`,
        subtitle: "Instalar tu config de tmux en otra máquina",
        icon: "download",
        haystack: "instalar install replicar curl otra maquina tmux",
        run: () => copy(`curl -fsSL ${origin}/tmux/install.sh | bash`, "Comando de instalación copiado"),
      },
      {
        id: "copy-agent",
        group: "Copiar comando",
        title: "Prompt para tu agente (setup-tmux.md)",
        subtitle: "Toda tu config de tmux en Markdown para Claude Code, Codex, Cursor…",
        icon: "sparkle",
        haystack: "agente prompt markdown md claude codex cursor replicar tmux",
        run: () => copy(data.agentMarkdown.replaceAll(data.originPlaceholder, origin), "Prompt para agente copiado"),
      },
    ];
  }, [data, onOpen, onClose]);

  const results = useMemo(() => {
    const terms = normalize(query.trim()).split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    return entries
      .filter((e) => {
        const h = normalize(`${e.title} ${e.haystack}`);
        return terms.every((t) => h.includes(t));
      })
      .slice(0, 30);
  }, [entries, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, Result[]>();
    for (const r of results) map.set(r.group, [...(map.get(r.group) ?? []), r]);
    return [...map.entries()];
  }, [results]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return onClose();
    if (!results.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      results[active]?.run();
    }
  };

  let index = -1;
  const open = wins.filter((w) => !w.closing);

  return (
    <>
      <div className="fixed inset-0 z-[850] animate-fade bg-black/25 backdrop-blur-[6px]" onMouseDown={onClose} />

      <div
        role="dialog"
        aria-label="Inicio"
        onKeyDown={onKeyDown}
        className={`glass-strong fixed left-1/2 z-[870] flex w-[min(640px,calc(100vw-16px))] -translate-x-1/2 animate-pop flex-col overflow-hidden rounded-[26px] ${
          mobile ? "top-3 max-h-[calc(100dvh-96px)]" : "top-[13vh] max-h-[72vh]"
        }`}
      >
        <label className="flex h-[60px] shrink-0 items-center gap-3 border-b border-[var(--glass-line)] px-5">
          <Icon name="search" className="size-[18px] text-ctp-overlay1" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            placeholder="Busca apps, atajos de tmux o comandos…"
            className="h-full flex-1 bg-transparent text-[16px] tracking-[-0.01em] outline-none placeholder:text-ctp-overlay0"
          />
          <kbd className="rounded-md bg-fg/[0.06] px-1.5 py-0.5 font-sans text-[11px] text-ctp-overlay1">esc</kbd>
        </label>

        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {query.trim() === "" ? (
            <>
              <p className="px-2 pt-1 pb-2 text-[11px] font-medium tracking-wide text-ctp-overlay1 uppercase">Aplicaciones</p>
              <div className="grid grid-cols-3 gap-1 sm:grid-cols-5">
                {APPS.map((a, i) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => onOpen(a.id)}
                    style={{ animationDelay: `${i * 30}ms` }}
                    className="group flex animate-rise flex-col items-center gap-2 rounded-2xl px-2 py-3 transition-colors hover:bg-fg/[0.06]"
                  >
                    <AppIcon icon={a.icon} color={a.color} size={52} className="transition-transform duration-300 ease-spring group-hover:-translate-y-0.5" />
                    <span className="text-center text-[12.5px] leading-tight">{a.name}</span>
                  </button>
                ))}
              </div>

              {open.length > 0 && (
                <>
                  <div className="mt-3 flex items-center justify-between px-2 pb-2">
                    <p className="text-[11px] font-medium tracking-wide text-ctp-overlay1 uppercase">Ventanas abiertas</p>
                    <button type="button" onClick={onShowWindows} className="text-xs font-medium text-accent hover:underline">
                      Ver todas
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 px-1">
                    {open.map((w) => {
                      const app = APPS.find((a) => a.id === w.id)!;
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => onOpen(w.id)}
                          className="flex items-center gap-2 rounded-full bg-fg/[0.05] py-1 pr-3 pl-1 text-[12.5px] transition-colors hover:bg-fg/[0.1]"
                        >
                          <AppIcon icon={app.icon} color={app.color} size={22} />
                          {app.name}
                          {w.min && <span className="text-ctp-overlay1">· minimizada</span>}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          ) : results.length === 0 ? (
            <p className="py-12 text-center text-sm text-ctp-overlay1">Sin resultados para “{query}”.</p>
          ) : (
            grouped.map(([group, items]) => (
              <div key={group} className="mb-1">
                <p className="px-3 pt-2 pb-1 text-[11px] font-medium tracking-wide text-ctp-overlay1 uppercase">{group}</p>
                {items.map((r) => {
                  index++;
                  const i = index;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onMouseMove={() => setActive(i)}
                      onClick={r.run}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors ${i === active ? "bg-fg/[0.07]" : ""}`}
                    >
                      {r.app ? (
                        <AppIcon icon={r.app.icon} color={r.app.color} size={32} />
                      ) : (
                        <span className={`grid size-8 shrink-0 place-items-center rounded-[30%] transition-colors ${i === active ? "bg-accent text-white" : "bg-fg/[0.06] text-ctp-subtext0"}`}>
                          <Icon name={r.icon ?? "search"} className="size-4" />
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate text-sm ${r.group === "Copiar comando" && r.icon === "copy" ? "font-mono text-[13px]" : ""}`}>{r.title}</span>
                        {r.subtitle && <span className="block truncate text-xs text-ctp-overlay1">{r.subtitle}</span>}
                      </span>
                      {r.keys && (
                        <span className="hidden shrink-0 sm:block">
                          <KeyCombo prefix={r.keys.prefix} keys={r.keys.keys} size="sm" />
                        </span>
                      )}
                      {i === active && <Icon name="chevron" className="size-4 shrink-0 text-ctp-overlay1" />}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {!mobile && (
          <div className="flex h-9 shrink-0 items-center gap-4 border-t border-[var(--glass-line)] px-5 text-[11px] text-ctp-overlay1">
            <span>↑↓ navegar</span>
            <span>↵ abrir</span>
            <span className="ml-auto">Ctrl+Alt+T terminal · Ctrl+Alt+W ventanas</span>
          </div>
        )}
      </div>
    </>
  );
}

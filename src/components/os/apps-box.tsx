"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icons";
import { AppIcon } from "./app-icon";
import { APPS } from "./apps";
import type { WinState } from "./window";

const STORAGE_KEY = "os-apps-box";

/**
 * Caja de apps en el escritorio. Se alimenta del registro APPS, así que cada app
 * nueva que se agregue en apps.tsx aparece aquí sola. Queda por debajo de las ventanas.
 */
export function AppsBox({ wins, onOpen }: { wins: WinState[]; onOpen: (id: string) => void }) {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === "collapsed";
    } catch {
      return false;
    }
  });
  const running = new Set(wins.filter((w) => !w.closing).map((w) => w.id));

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem(STORAGE_KEY, next ? "collapsed" : "open");
    } catch {}
  };

  return (
    <section
      aria-label="Mis apps"
      onMouseDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.stopPropagation()}
      className="glass absolute top-4 left-4 z-0 w-[300px] animate-rise overflow-hidden rounded-[22px]"
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={!collapsed}
        className="flex h-11 w-full items-center gap-2 px-4 text-left transition-colors hover:bg-fg/[0.04]"
      >
        <Icon name="grid" className="size-4 text-ctp-overlay1" />
        <span className="text-[13px] font-medium">Mis apps</span>
        <span className="rounded-full bg-fg/[0.07] px-2 py-0.5 text-[11px] text-ctp-overlay1 tabular-nums">{APPS.length}</span>
        <Icon
          name="chevron"
          className={`ml-auto size-4 text-ctp-overlay1 transition-transform duration-200 ${collapsed ? "" : "rotate-90"}`}
        />
      </button>

      {!collapsed && (
        <div className="grid grid-cols-3 gap-1 border-t border-[var(--glass-line)] p-2">
          {APPS.map((a, i) => (
            <button
              key={a.id}
              type="button"
              title={a.description}
              onClick={() => onOpen(a.id)}
              style={{ animationDelay: `${i * 25}ms` }}
              className="group relative flex animate-rise flex-col items-center gap-1.5 rounded-2xl px-1 py-2.5 transition-colors hover:bg-fg/[0.06]"
            >
              <AppIcon icon={a.icon} color={a.color} size={44} className="transition-transform duration-300 ease-spring group-hover:-translate-y-0.5" />
              <span className="line-clamp-2 text-center text-[11.5px] leading-tight">{a.name}</span>
              {running.has(a.id) && <span aria-label="abierta" className="absolute top-2 right-3 size-1.5 rounded-full bg-accent" />}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/ui/icons";
import { AppIcon } from "./app-icon";
import { APPS, type AppDef } from "./apps";
import { Logo } from "./logo";
import { BatteryGlyph, CalendarPopover, ControlCenter, useBattery, useNow, useOnline, type Popover } from "./status";
import type { WinState } from "./window";

/** Alto reservado abajo para la isla (el área de ventanas termina encima). */
export const SHELF_SPACE = { desktop: 76, mobile: 70 };

type Props = {
  wins: WinState[];
  active: string | null;
  mobile: boolean;
  overview: null | "windows" | "apps";
  popover: Popover;
  setPopover: (p: Popover) => void;
  onApp: (id: string) => void;
  onLauncher: () => void;
  onWindows: () => void;
  onOpenSettings: () => void;
  onCloseAll: () => void;
  onArrange: () => void;
  onPower: (mode: "off" | "restart") => void;
};

/** La isla: una sola barra flotante con inicio, apps, ventanas, reloj y estado. */
export function Shelf({ wins, active, mobile, overview, popover, setPopover, onApp, onLauncher, onWindows, onOpenSettings, onCloseAll, onArrange, onPower }: Props) {
  const now = useNow();
  const online = useOnline();
  const battery = useBattery();
  const open = wins.filter((w) => !w.closing);
  const running = new Set(open.map((w) => w.id));
  const pinned = APPS.filter((a) => a.pinned);
  const extra = APPS.filter((a) => !a.pinned && running.has(a.id));
  const time = now.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });
  const btn = mobile ? "size-10" : "size-11";
  const date = now.toLocaleDateString("es", { weekday: "short", day: "numeric" }).replace(/\./g, "");

  const appButton = (app: AppDef) => {
    const win = open.find((w) => w.id === app.id);
    const isActive = active === app.id && !win?.min && !overview;
    return (
      <ShelfItem key={app.id} label={app.name} hint={win ? (win.min ? "minimizada" : isActive ? "activa" : "abierta") : undefined}>
        <button
          type="button"
          aria-label={app.name}
          onClick={() => onApp(app.id)}
          className={`relative grid ${btn} place-items-center rounded-2xl transition-colors duration-200 ${isActive ? "bg-fg/[0.08]" : "hover:bg-fg/[0.06]"}`}
        >
          <AppIcon
            icon={app.icon}
            color={app.color}
            size={mobile ? 30 : 34}
            className={`transition-transform duration-300 ease-spring group-hover:-translate-y-0.5 group-active:scale-90 ${win?.min ? "opacity-60" : ""}`}
          />
          {win && (
            <span
              className={`absolute bottom-[3px] left-1/2 h-[3px] -translate-x-1/2 rounded-full transition-all duration-300 ${
                isActive ? "w-4 bg-accent" : "w-[3px] bg-ctp-overlay1"
              }`}
            />
          )}
        </button>
      </ShelfItem>
    );
  };

  return (
    <div
      onMouseDown={(e) => e.stopPropagation()}
      className={`fixed z-[800] ${mobile ? "inset-x-2 bottom-2" : "bottom-3 left-1/2 -translate-x-1/2"}`}
    >
      <nav aria-label="Barra del sistema" className={`glass flex h-14 items-center rounded-[22px] px-1.5 ${mobile ? "w-full gap-0.5" : "gap-1"}`}>
        <ShelfItem label="Inicio" hint="⌘K">
          <button
            type="button"
            aria-label="Inicio"
            onClick={onLauncher}
            className={`grid ${btn} place-items-center rounded-2xl text-ctp-text transition-colors duration-200 ${overview === "apps" ? "bg-fg/[0.1]" : "hover:bg-fg/[0.06]"}`}
          >
            <Logo size={22} className="transition-transform duration-300 ease-spring group-hover:rotate-90" />
          </button>
        </ShelfItem>

        <Divider tight={mobile} />
        <div className={`flex items-center ${mobile ? "min-w-0 flex-1 gap-0.5 overflow-x-auto" : "gap-1"}`}>
          {pinned.map(appButton)}
          {extra.map(appButton)}
        </div>
        <Divider tight={mobile} />

        <ShelfItem label="Ventanas" hint="Ctrl+Alt+W">
          <button
            type="button"
            aria-label="Ventanas"
            onClick={onWindows}
            className={`relative grid ${btn} place-items-center rounded-2xl text-ctp-subtext0 transition-colors duration-200 ${overview === "windows" ? "bg-fg/[0.1] text-ctp-text" : "hover:bg-fg/[0.06]"}`}
          >
            <Icon name="layers" className="size-5" strokeWidth={1.8} />
            {open.length > 0 && (
              <span className="absolute top-1.5 right-1.5 grid size-4 place-items-center rounded-full bg-accent text-[9.5px] font-semibold text-white tabular-nums">
                {open.length}
              </span>
            )}
          </button>
        </ShelfItem>

        <div className="relative flex items-center">
          {!mobile && (
            <button
              type="button"
              onClick={() => setPopover(popover === "calendar" ? null : "calendar")}
              className={`flex h-11 flex-col items-end justify-center rounded-2xl px-3 leading-tight transition-colors ${popover === "calendar" ? "bg-fg/[0.1]" : "hover:bg-fg/[0.06]"}`}
            >
              <span className="text-[13px] font-medium tabular-nums">{time}</span>
              <span className="text-[10.5px] text-ctp-overlay1 capitalize">{date}</span>
            </button>
          )}
          <button
            type="button"
            aria-label="Centro de control"
            onClick={() => setPopover(popover === "system" ? null : "system")}
            className={`flex h-11 items-center gap-2.5 rounded-2xl ${mobile ? "px-2" : "px-3"} text-ctp-subtext0 transition-colors ${popover === "system" ? "bg-fg/[0.1]" : "hover:bg-fg/[0.06]"}`}
          >
            {!mobile && <Icon name="wifi" className={`size-4 ${online ? "" : "opacity-40"}`} strokeWidth={2} />}
            <BatteryGlyph info={battery} />
          </button>

          {popover === "calendar" && <CalendarPopover now={now} />}
          {popover === "system" && (
            <ControlCenter
              online={online}
              battery={battery}
              windowCount={open.length}
              onOpenSettings={onOpenSettings}
              onCloseAll={onCloseAll}
              onArrange={onArrange}
              onShowWindows={onWindows}
              onPower={onPower}
              close={() => setPopover(null)}
            />
          )}
        </div>
      </nav>
    </div>
  );
}

function Divider({ tight }: { tight?: boolean }) {
  return <span className={`h-6 w-px shrink-0 bg-[var(--glass-line)] ${tight ? "mx-0.5" : "mx-1"}`} />;
}

/** Elemento de la isla con su etiqueta flotante al pasar el mouse. */
function ShelfItem({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="group relative shrink-0">
      {children}
      <span className="glass-strong pointer-events-none absolute bottom-full left-1/2 mb-3 hidden -translate-x-1/2 animate-fade rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap group-hover:block">
        {label}
        {hint && <span className="ml-1.5 text-ctp-overlay1">{hint}</span>}
      </span>
    </div>
  );
}

"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Icon, type IconName } from "@/components/ui/icons";
import { toggleTheme, usePref } from "./prefs";

export type Popover = "calendar" | "system" | null;

export type BatteryInfo = { level: number; charging: boolean } | null;
type BatteryManager = EventTarget & { level: number; charging: boolean };

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function useOnline() {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener("online", cb);
      window.addEventListener("offline", cb);
      return () => {
        window.removeEventListener("online", cb);
        window.removeEventListener("offline", cb);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}

/** Batería real del dispositivo (Battery Status API, disponible en Chromium). */
export function useBattery(): BatteryInfo {
  const [info, setInfo] = useState<BatteryInfo>(null);
  useEffect(() => {
    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryManager> };
    if (!nav.getBattery) return;
    let bat: BatteryManager | null = null;
    const update = () => bat && setInfo({ level: bat.level, charging: bat.charging });
    nav.getBattery().then((b) => {
      bat = b;
      update();
      b.addEventListener("levelchange", update);
      b.addEventListener("chargingchange", update);
    });
    return () => {
      bat?.removeEventListener("levelchange", update);
      bat?.removeEventListener("chargingchange", update);
    };
  }, []);
  return info;
}

function useFullscreen() {
  return useSyncExternalStore(
    (cb) => {
      document.addEventListener("fullscreenchange", cb);
      return () => document.removeEventListener("fullscreenchange", cb);
    },
    () => Boolean(document.fullscreenElement),
    () => false,
  );
}

export function BatteryGlyph({ info }: { info: BatteryInfo }) {
  const level = info?.level ?? 1;
  return (
    <span className="relative inline-flex h-[11px] w-[22px] items-center rounded-[3.5px] border-[1.5px] border-current p-[1.5px] opacity-90">
      <span
        className={`h-full rounded-[1.5px] ${level < 0.2 && !info?.charging ? "bg-[#e5484d]" : "bg-current"}`}
        style={{ width: `${Math.max(10, level * 100)}%` }}
      />
      <span className="absolute -right-[4px] h-[5px] w-[2px] rounded-r-sm bg-current" />
    </span>
  );
}

const panel = "glass-strong absolute bottom-full z-[950] mb-3 animate-drop rounded-3xl p-3";

export function CalendarPopover({ now }: { now: Date }) {
  const [offset, setOffset] = useState(0);
  const view = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const startDay = (view.getDay() + 6) % 7; // lunes primero
  const days = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((startDay + days) / 7) * 7 }, (_, i) => i - startDay + 1);
  const isToday = (d: number) => offset === 0 && d === now.getDate();

  return (
    <div className={`${panel} right-0 w-72`}>
      <div className="px-2 pt-1">
        <p className="text-[34px] leading-none font-light tracking-tight tabular-nums">
          {now.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" })}
        </p>
        <p className="mt-1 text-[13px] text-ctp-overlay1 first-letter:uppercase">
          {now.toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" })}
        </p>
      </div>
      <div className="mt-4 flex items-center justify-between px-1">
        <p className="pl-1 text-[13px] font-medium first-letter:uppercase">{view.toLocaleDateString("es", { month: "long", year: "numeric" })}</p>
        <div className="flex">
          <button type="button" onClick={() => setOffset((o) => o - 1)} className="grid size-7 place-items-center rounded-full hover:bg-fg/[0.08]" aria-label="Mes anterior">
            <Icon name="chevron" className="size-4 rotate-180" />
          </button>
          <button type="button" onClick={() => setOffset((o) => o + 1)} className="grid size-7 place-items-center rounded-full hover:bg-fg/[0.08]" aria-label="Mes siguiente">
            <Icon name="chevron" className="size-4" />
          </button>
        </div>
      </div>
      <div className="mt-1 grid grid-cols-7 gap-y-0.5 text-center text-xs">
        {["L", "M", "X", "J", "V", "S", "D"].map((d) => (
          <span key={d} className="py-1 text-ctp-overlay0">
            {d}
          </span>
        ))}
        {cells.map((d, i) => (
          <span
            key={i}
            className={`mx-auto grid size-8 place-items-center rounded-full tabular-nums ${
              d < 1 || d > days ? "" : isToday(d) ? "bg-accent font-semibold text-white" : "hover:bg-fg/[0.06]"
            }`}
          >
            {d >= 1 && d <= days ? d : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

function Tile({ icon, title, subtitle, on, onClick }: { icon: IconName; title: string; subtitle?: string; on?: boolean; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`flex h-[60px] items-center gap-3 rounded-2xl px-3.5 text-left transition-all duration-200 active:scale-[0.97] disabled:cursor-default disabled:active:scale-100 ${
        on ? "bg-accent text-white" : "bg-fg/[0.06] hover:bg-fg/[0.1]"
      }`}
    >
      <span className={`grid size-8 shrink-0 place-items-center rounded-full ${on ? "bg-white/20" : "bg-fg/[0.07]"}`}>
        <Icon name={icon} className="size-4" strokeWidth={2} />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[13px] font-medium">{title}</span>
        {subtitle && <span className={`block truncate text-[11px] ${on ? "text-white/75" : "text-ctp-overlay1"}`}>{subtitle}</span>}
      </span>
    </button>
  );
}

/** Centro de control: ajustes rápidos, ventanas y energía. */
export function ControlCenter({
  online,
  battery,
  windowCount,
  onOpenSettings,
  onCloseAll,
  onArrange,
  onShowWindows,
  onPower,
  close,
}: {
  online: boolean;
  battery: BatteryInfo;
  windowCount: number;
  onOpenSettings: () => void;
  onCloseAll: () => void;
  onArrange: () => void;
  onShowWindows: () => void;
  onPower: (mode: "off" | "restart") => void;
  close: () => void;
}) {
  const theme = usePref("theme");
  const fullscreen = useFullscreen();
  const [powerMenu, setPowerMenu] = useState(false);
  const run = (fn: () => void) => () => {
    close();
    fn();
  };

  return (
    <div className={`${panel} right-0 w-[min(340px,calc(100vw-16px))]`}>
      <div className="grid grid-cols-2 gap-2">
        <Tile icon="wifi" title="Red" subtitle={online ? "Conectado" : "Sin conexión"} on={online} />
        <Tile icon={theme === "dark" ? "moon" : "sun"} title={theme === "dark" ? "Oscuro" : "Claro"} subtitle="Estilo" on={theme === "dark"} onClick={toggleTheme} />
        <Tile
          icon="maximize"
          title="Pantalla"
          subtitle={fullscreen ? "Completa" : "Normal"}
          on={fullscreen}
          onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}
        />
        <Tile icon="layers" title="Ventanas" subtitle="Ver todas" onClick={windowCount ? run(onShowWindows) : undefined} />
        <Tile icon="grid" title="Organizar" subtitle="En cuadrícula" onClick={windowCount ? run(onArrange) : undefined} />
        <Tile icon="x" title="Cerrar todo" subtitle={`${windowCount} abiertas`} onClick={windowCount ? run(onCloseAll) : undefined} />
      </div>

      <div className="mt-3 flex items-center gap-2 border-t border-[var(--glass-line)] pt-3">
        <span className="flex h-8 items-center gap-2 px-1.5 text-xs text-ctp-overlay1 tabular-nums">
          <BatteryGlyph info={battery} />
          {battery ? `${Math.round(battery.level * 100)}%${battery.charging ? " · cargando" : ""}` : "Batería"}
        </span>
        <div className="ml-auto flex gap-1.5">
          <button
            type="button"
            aria-label="Configuración"
            title="Configuración"
            onClick={run(onOpenSettings)}
            className="grid size-8 place-items-center rounded-full bg-fg/[0.06] transition-colors hover:bg-fg/[0.12]"
          >
            <Icon name="gear" className="size-4" strokeWidth={2} />
          </button>
          <button
            type="button"
            aria-label="Apagar"
            title="Apagar"
            onClick={() => setPowerMenu((v) => !v)}
            className={`grid size-8 place-items-center rounded-full transition-colors ${powerMenu ? "bg-fg/[0.16]" : "bg-fg/[0.06] hover:bg-fg/[0.12]"}`}
          >
            <Icon name="power" className="size-4" strokeWidth={2} />
          </button>
        </div>
      </div>

      {powerMenu && (
        <div className="mt-2 grid animate-drop grid-cols-2 gap-2">
          {(
            [
              ["restart", "Reiniciar"],
              ["off", "Apagar"],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={run(() => onPower(mode))}
              className="h-9 rounded-xl bg-fg/[0.06] text-[13px] font-medium transition-colors hover:bg-fg/[0.12]"
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

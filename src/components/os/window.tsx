"use client";

import { useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/icons";
import { AppIcon } from "./app-icon";
import type { AppDef } from "./apps";

export type Snap = "max" | "left" | "right";
export type WinState = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  min: boolean;
  max: boolean;
  tile: "left" | "right" | null;
  closing?: boolean;
};
type Rect = { x: number; y: number; w: number; h: number };
type Area = { w: number; h: number };

const MIN_W = 380;
const MIN_H = 260;
const HANDLES = ["n", "s", "e", "w", "ne", "nw", "se", "sw"] as const;

/** Separación entre ventanas acopladas y los bordes: el escritorio "respira". */
export const GAP = 8;

export function geometry(win: Pick<WinState, "x" | "y" | "w" | "h" | "max" | "tile">, area: Area, mobile: boolean): Rect {
  if (mobile) return { x: 0, y: 0, w: area.w, h: area.h };
  if (win.max) return { x: GAP, y: GAP, w: area.w - GAP * 2, h: area.h - GAP };
  const half = Math.round(area.w / 2);
  if (win.tile === "left") return { x: GAP, y: GAP, w: half - GAP * 1.5, h: area.h - GAP };
  if (win.tile === "right") return { x: half + GAP / 2, y: GAP, w: area.w - half - GAP * 1.5, h: area.h - GAP };
  return { x: win.x, y: win.y, w: win.w, h: win.h };
}

/** Rectángulo de la vista previa al acoplar. */
export function snapRect(snap: Snap, area: Area): Rect {
  return geometry({ x: 0, y: 0, w: 0, h: 0, max: snap === "max", tile: snap === "max" ? null : snap }, area, false);
}

const handleClass: Record<(typeof HANDLES)[number], string> = {
  n: "-top-1 left-3 right-3 h-2 cursor-ns-resize",
  s: "-bottom-1 left-3 right-3 h-2 cursor-ns-resize",
  e: "-right-1 top-3 bottom-3 w-2 cursor-ew-resize",
  w: "-left-1 top-3 bottom-3 w-2 cursor-ew-resize",
  ne: "-top-1 -right-1 size-4 cursor-nesw-resize",
  sw: "-bottom-1 -left-1 size-4 cursor-nesw-resize",
  nw: "-top-1 -left-1 size-4 cursor-nwse-resize",
  se: "-bottom-1 -right-1 size-4 cursor-nwse-resize",
};

type Props = {
  win: WinState;
  app: AppDef;
  active: boolean;
  area: Area;
  mobile: boolean;
  onFocus: () => void;
  onUpdate: (patch: Partial<WinState>) => void;
  onClose: () => void;
  onMinimize: () => void;
  onToggleMax: () => void;
  onSnapPreview: (snap: Snap | null) => void;
  /** Vista de ventanas: transformación hacia su miniatura y acción al elegirla. */
  expose?: { tx: number; ty: number; s: number } | null;
  onPick?: () => void;
  children: ReactNode;
};

export function Window({ win, app, active, area, mobile, onFocus, onUpdate, onClose, onMinimize, onToggleMax, onSnapPreview, expose, onPick, children }: Props) {
  // Geometría "en vivo" durante arrastre/resize: no re-renderiza el escritorio en cada pixel
  const [live, setLive] = useState<Rect | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const g = live ?? geometry(win, area, mobile);
  const docked = mobile || win.max || win.tile !== null;
  const radius = mobile ? 0 : 14;

  const areaBox = () => frameRef.current!.parentElement!.getBoundingClientRect();

  const startDrag = (e: React.PointerEvent) => {
    if (e.button !== 0 || mobile || (e.target as HTMLElement).closest("button")) return;
    e.preventDefault();
    const ar = areaBox();
    const start = { x: e.clientX, y: e.clientY };
    let base = geometry(win, area, false);
    let detached = !docked;
    let rect = base;
    let snap: Snap | null = null;

    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - start.x;
      const dy = ev.clientY - start.y;
      if (!detached) {
        if (Math.hypot(dx, dy) < 8) return;
        // Al arrastrar una ventana maximizada/acoplada, se restaura bajo el cursor
        detached = true;
        const ratio = (start.x - ar.left - base.x) / base.w;
        base = { x: start.x - ar.left - win.w * ratio, y: Math.max(0, start.y - ar.top - 20), w: win.w, h: win.h };
        onUpdate({ max: false, tile: null });
      }
      const px = ev.clientX - ar.left;
      const py = ev.clientY - ar.top;
      rect = {
        ...base,
        x: Math.max(-base.w + 120, Math.min(area.w - 120, base.x + dx)),
        y: Math.max(0, Math.min(area.h - 44, base.y + dy)),
      };
      setLive(rect);
      const next: Snap | null = py <= 2 ? "max" : px <= 2 ? "left" : px >= area.w - 3 ? "right" : null;
      if (next !== snap) {
        snap = next;
        onSnapPreview(snap);
      }
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      onSnapPreview(null);
      if (!detached) return;
      onUpdate({ x: rect.x, y: rect.y, max: snap === "max", tile: snap === "left" || snap === "right" ? snap : null });
      setLive(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const startResize = (dir: string) => (e: React.PointerEvent) => {
    if (e.button !== 0 || docked) return;
    e.preventDefault();
    e.stopPropagation();
    onFocus();
    const start = { x: e.clientX, y: e.clientY };
    const b: Rect = { x: win.x, y: win.y, w: win.w, h: win.h };
    let rect = b;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - start.x;
      const dy = ev.clientY - start.y;
      let { x, y, w, h } = b;
      if (dir.includes("e")) w = Math.max(MIN_W, b.w + dx);
      if (dir.includes("s")) h = Math.max(MIN_H, b.h + dy);
      if (dir.includes("w")) {
        w = Math.max(MIN_W, b.w - dx);
        x = b.x + b.w - w;
      }
      if (dir.includes("n")) {
        h = Math.max(MIN_H, b.h - dy);
        y = b.y + b.h - h;
        if (y < 0) {
          h += y;
          y = 0;
        }
      }
      rect = { x, y, w, h };
      setLive(rect);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      onUpdate(rect);
      setLive(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const hidden = win.min || win.closing;

  return (
    <div
      ref={frameRef}
      role="dialog"
      aria-label={app.name}
      data-animate={live ? "false" : "true"}
      data-active={active ? "true" : "false"}
      data-expose={expose ? "true" : undefined}
      onPointerDownCapture={onFocus}
      className="os-window absolute flex flex-col"
      style={{
        left: g.x,
        top: g.y,
        width: g.w,
        height: g.h,
        zIndex: win.z,
        borderRadius: radius,
        ...(expose
          ? {
              opacity: win.closing ? 0 : 1,
              transform: `translate(${expose.tx}px, ${expose.ty}px) scale(${expose.s})`,
              transformOrigin: "0 0",
              ["--s" as string]: expose.s,
            }
          : {
              opacity: hidden ? 0 : 1,
              transform: win.min ? "translateY(40%) scale(0.5)" : win.closing ? "scale(0.94)" : undefined,
              transformOrigin: "50% 100%",
              pointerEvents: hidden ? "none" : undefined,
            }),
      }}
    >
      <div className="os-window-inner flex h-full animate-win-open flex-col overflow-hidden bg-ink" style={{ borderRadius: "inherit" }}>
        {/* Barra de título: misma superficie que la app, controles agrupados a la derecha */}
        <div
          onPointerDown={startDrag}
          onDoubleClick={(e) => !(e.target as HTMLElement).closest("button") && onToggleMax()}
          className={`flex h-10 shrink-0 items-center gap-2.5 bg-ctp-mantle pr-1.5 pl-3 ${
            app.id === "atajos" || app.id === "replicar" ? "" : "border-b border-[var(--win-line)]"
          }`}
        >
          <AppIcon icon={app.icon} color={app.color} size={20} className={`transition-opacity ${active ? "" : "opacity-50 grayscale"}`} />
          <p className={`min-w-0 flex-1 truncate text-[13px] font-medium tracking-[-0.01em] transition-colors ${active ? "text-ctp-text" : "text-ctp-overlay1"}`}>
            {app.name}
          </p>
          <div className="flex items-center gap-0.5">
            <WinButton label="Minimizar" onClick={onMinimize} icon="minimize" />
            {!mobile && <WinButton label={win.max || win.tile ? "Restaurar" : "Maximizar"} onClick={onToggleMax} icon={win.max || win.tile ? "restore" : "maximize"} />}
            <WinButton label="Cerrar" onClick={onClose} icon="x" danger />
          </div>
        </div>

        {/* Contenido */}
        <div className="@container relative min-h-0 flex-1 overflow-auto select-text">{children}</div>
      </div>

      {expose && (
        <button
          type="button"
          aria-label={`Ir a ${app.name}`}
          onClick={onPick}
          className="expose-pick absolute inset-0 z-30 cursor-pointer"
          style={{ borderRadius: "inherit" }}
        />
      )}

      {!docked && !expose && HANDLES.map((h) => <div key={h} onPointerDown={startResize(h)} className={`absolute z-10 ${handleClass[h]}`} />)}
    </div>
  );
}

function WinButton({ label, icon, onClick, danger }: { label: string; icon: IconName; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`grid h-7 w-8 place-items-center rounded-lg text-ctp-overlay1 transition-colors duration-150 ${
        danger ? "hover:bg-[#e5484d] hover:text-white" : "hover:bg-fg/[0.08] hover:text-ctp-text"
      }`}
    >
      <Icon name={icon} className="size-4" strokeWidth={1.8} />
    </button>
  );
}

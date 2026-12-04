"use client";

import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/icons";

/** Piezas de interfaz compartidas por la app de diagramas. */

export const inputCls =
  "h-8 w-full rounded-lg border border-fg/[0.1] bg-ctp-mantle px-2.5 text-[12.5px] text-ctp-text outline-none transition-colors placeholder:text-ctp-overlay0 focus:border-accent";
export const selectCls = `${inputCls} cursor-pointer pr-7`;

export function ToolButton({
  icon,
  label,
  onClick,
  disabled,
  active,
  showLabel,
  kbd,
  badge,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  showLabel?: boolean;
  kbd?: string;
  badge?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={kbd ? `${label} (${kbd})` : label}
      aria-label={label}
      aria-pressed={active}
      className={`relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-medium transition-all active:scale-95 disabled:pointer-events-none disabled:opacity-35 ${
        active ? "bg-accent/12 text-accent" : "text-ctp-subtext1 hover:bg-fg/[0.06] hover:text-ctp-text"
      }`}
    >
      <Icon name={icon} className="size-4" />
      {showLabel && <span className="hidden @3xl:inline">{label}</span>}
      {!!badge && <span className="grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-white tabular-nums">{badge}</span>}
    </button>
  );
}

export function Segmented<T extends string>({ value, onChange, options, size = "sm" }: { value: T; onChange: (v: T) => void; options: { id: T; label: string }[]; size?: "sm" | "xs" }) {
  return (
    <div className="inline-flex max-w-full gap-0.5 overflow-x-auto rounded-lg bg-fg/[0.06] p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          className={`shrink-0 rounded-md font-medium whitespace-nowrap transition-all ${size === "xs" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-[12px]"} ${
            value === o.id ? "bg-ctp-base text-ctp-text shadow-sm light:bg-white" : "text-ctp-overlay1 hover:text-ctp-text"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ on, onChange, label, title }: { on: boolean; onChange: (v: boolean) => void; label: string; title?: string }) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={on}
      onClick={() => onChange(!on)}
      className={`rounded-md px-2 py-1 text-[10.5px] font-bold tracking-wide transition-all active:scale-95 ${
        on ? "bg-accent text-white shadow-sm" : "bg-fg/[0.06] text-ctp-overlay1 hover:bg-fg/[0.1] hover:text-ctp-text"
      }`}
    >
      {label}
    </button>
  );
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-t border-[var(--win-line)] px-4 py-3.5">
      <div className="mb-2.5 flex items-center gap-2">
        <h4 className="flex-1 text-[11px] font-semibold tracking-wide text-ctp-overlay1 uppercase">{title}</h4>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-medium text-ctp-overlay1">{label}</span>
      {children}
    </label>
  );
}

export function download(data: Blob | string, filename: string, type = "text/plain") {
  const blob = typeof data === "string" ? new Blob([data], { type }) : data;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

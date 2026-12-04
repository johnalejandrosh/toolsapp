"use client";

import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/icons";

/** Selector de vistas estilo GNOME, pegado bajo la barra de título. */
export function AppTabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { id: T; label: string; icon?: IconName }[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="sticky top-0 z-30 flex h-11 items-center justify-center border-b border-fg/[0.08] bg-ctp-mantle px-3">
      <div role="tablist" className="flex max-w-full gap-1 overflow-x-auto rounded-xl bg-fg/[0.05] p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={value === t.id}
            onClick={() => onChange(t.id)}
            className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1 text-[13px] font-medium whitespace-nowrap transition-all duration-200 ${
              value === t.id ? "bg-ctp-base text-ctp-text shadow-sm light:bg-white" : "text-ctp-overlay1 hover:text-ctp-text"
            }`}
          >
            {t.icon && <Icon name={t.icon} className="size-3.5" />}
            {t.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Grupo de filas tipo "preferences group" de libadwaita. */
export function Group({ title, description, children }: { title?: string; description?: string; children: ReactNode }) {
  return (
    <section className="mb-6">
      {title && <h3 className="mb-1 px-1 text-[13px] font-semibold">{title}</h3>}
      {description && <p className="mb-2 px-1 text-xs text-ctp-overlay1">{description}</p>}
      <div className="overflow-hidden rounded-2xl border border-[var(--win-line)] bg-ctp-base">{children}</div>
    </section>
  );
}

export function Row({ title, subtitle, children }: { title: ReactNode; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center gap-4 border-b border-fg/[0.06] px-4 py-2.5 last:border-b-0">
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px]">{title}</p>
        {subtitle && <p className="mt-0.5 text-xs text-ctp-overlay1">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { FOCUS_BINDING_EVENT } from "@/components/os/events";
import { CliList } from "@/components/tmux/cli-list";
import { BindingsExplorer } from "@/components/tmux/explorer";
import { AppTabs } from "./app-ui";

type Tab = "atajos" | "shell";

export function ShortcutsApp() {
  const [tab, setTab] = useState<Tab>("atajos");

  // Si la búsqueda pide enfocar un atajo, vuelve a la pestaña de atajos
  useEffect(() => {
    const onFocus = () => setTab("atajos");
    window.addEventListener(FOCUS_BINDING_EVENT, onFocus);
    return () => window.removeEventListener(FOCUS_BINDING_EVENT, onFocus);
  }, []);

  return (
    <div>
      <AppTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "atajos", label: "Atajos", icon: "keyboard" },
          { id: "shell", label: "Desde la shell", icon: "terminal" },
        ]}
      />
      <div className="px-5 pb-6">
        {tab === "atajos" ? (
          <BindingsExplorer />
        ) : (
          <div className="pt-4">
            <p className="mb-2 text-xs text-ctp-overlay1">Para cuando estás fuera de tmux o quieres automatizar. Click para copiar.</p>
            <CliList />
          </div>
        )}
      </div>
    </div>
  );
}

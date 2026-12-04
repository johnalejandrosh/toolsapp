"use client";

import { useSyncExternalStore } from "react";
import { CopyButton } from "@/components/ui/copy-button";
import { Icon } from "@/components/ui/icons";

const subscribe = () => () => {};

/** Comando curl con el origen real desde donde estás viendo la app. */
export function InstallCommand() {
  const origin = useSyncExternalStore(subscribe, () => window.location.origin, () => "http://localhost:3000");
  const local = /localhost|127\.0\.0\.1/.test(origin);
  const cmd = `curl -fsSL ${origin}/tmux/install.sh | bash`;

  return (
    <div>
      <div className="flex items-center gap-3 rounded-xl border border-fg/[0.08] bg-ctp-mantle/50 py-2 pr-2 pl-4">
        <code className="min-w-0 flex-1 truncate font-mono text-[13px]">
          <span className="text-ctp-overlay0">$ </span>
          {cmd}
        </code>
        <CopyButton text={cmd} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ctp-overlay1">
        <a href="/tmux/install.sh" download="install.sh" className="inline-flex items-center gap-1.5 transition-colors hover:text-ctp-text">
          <Icon name="download" className="size-3.5" />
          Descargar install.sh
        </a>
        <a href="/tmux/install.sh" target="_blank" className="inline-flex items-center gap-1.5 transition-colors hover:text-ctp-text">
          <Icon name="arrowRight" className="size-3.5" />
          Ver el script
        </a>
        <span>
          Opciones: <code className="font-mono text-ctp-subtext0">| bash -s -- --no-deps</code> · <code className="font-mono text-ctp-subtext0">--no-font</code>
        </span>
      </div>
      {local && (
        <p className="mt-3 text-xs leading-relaxed text-ctp-overlay1">
          Estás en <span className="font-mono">localhost</span>: desde otra máquina cambia el host por la IP de esta en tu red (ej.{" "}
          <span className="font-mono text-ctp-subtext0">ipconfig getifaddr en0</span>), o descarga el script y llévalo tú.
        </p>
      )}
    </div>
  );
}

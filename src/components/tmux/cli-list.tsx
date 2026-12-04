"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icons";
import { cliCommands } from "@/data/tmux";

export function CliList() {
  const [copied, setCopied] = useState<string | null>(null);

  const copy = (cmd: string) => {
    navigator.clipboard?.writeText(cmd);
    setCopied(cmd);
    setTimeout(() => setCopied((c) => (c === cmd ? null : c)), 1200);
  };

  return (
    <ul className="divide-y divide-fg/[0.04]">
      {cliCommands.map((c) => (
        <li key={c.command}>
          <button
            type="button"
            onClick={() => copy(c.command)}
            className="group grid w-full grid-cols-1 items-center gap-x-6 gap-y-1 rounded-lg px-2 py-3 text-left transition-colors hover:bg-fg/[0.02] @xl:grid-cols-[1fr_auto]"
          >
            <span className="truncate font-mono text-[13px] text-ctp-text">{c.command}</span>
            <span className="flex items-center gap-2 text-xs text-ctp-overlay1">
              {copied === c.command ? "copiado" : c.description}
              <Icon
                name={copied === c.command ? "check" : "copy"}
                className={`size-3 ${copied === c.command ? "text-ctp-green" : "opacity-0 group-hover:opacity-100"}`}
              />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

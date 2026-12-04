"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { CopyButton, DownloadButton } from "@/components/ui/copy-button";
import { Icon } from "@/components/ui/icons";

const subscribe = () => () => {};

/** Prompt en Markdown para pegarle a un agente (Claude Code, Codex, Cursor…). */
export function AgentPrompt({ markdown, placeholder }: { markdown: string; placeholder: string }) {
  const origin = useSyncExternalStore(subscribe, () => window.location.origin, () => "http://localhost:3000");
  const [open, setOpen] = useState(false);
  const md = useMemo(() => markdown.replaceAll(placeholder, origin), [markdown, placeholder, origin]);
  const lines = md.split("\n").length;
  const tokens = Math.round(md.length / 4 / 100) * 100;
  const url = `${origin}/tmux/setup.md`;

  return (
    <div className="overflow-hidden rounded-xl border border-fg/[0.08] light:bg-white/60">
      <div className="flex flex-col gap-4 p-4 @lg:flex-row @lg:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-ctp-mauve/10 text-ctp-mauve">
            <Icon name="sparkle" className="size-[18px]" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium">setup-tmux.md</p>
            <p className="mt-0.5 text-xs text-ctp-overlay1">
              Instrucciones + tus archivos completos · {lines} líneas · ~{tokens.toLocaleString("es")} tokens
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <CopyButton text={md} label="Copiar" />
          <DownloadButton text={md} filename="setup-tmux.md" />
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-ctp-overlay1 transition-colors hover:bg-fg/[0.05] hover:text-ctp-text"
          >
            <Icon name="chevron" className={`size-3.5 transition-transform duration-300 ${open ? "rotate-90" : ""}`} />
            {open ? "Ocultar" : "Ver"}
          </button>
        </div>
      </div>

      {open && (
        <pre className="max-h-[460px] animate-rise overflow-auto border-t border-fg/[0.06] bg-ctp-mantle/40 px-4 py-3 font-mono text-[12px] leading-[1.7] whitespace-pre-wrap text-ctp-subtext1">
          {md}
        </pre>
      )}

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-fg/[0.06] px-4 py-2.5 text-xs text-ctp-overlay1">
        <span>o pásale la URL:</span>
        <code className="min-w-0 truncate font-mono text-ctp-subtext0">{url}</code>
        <CopyButton text={url} label="" />
      </div>
    </div>
  );
}

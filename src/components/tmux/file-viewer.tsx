"use client";

import { useState } from "react";
import { CopyButton, DownloadButton } from "@/components/ui/copy-button";

type File = { target: string; name: string; content: string; executable: boolean };

function Line({ text }: { text: string }) {
  const trimmed = text.trimStart();
  if (trimmed.startsWith("#")) return <span className="text-ctp-overlay0 italic">{text}</span>;
  const m = text.match(/^(\s*)(set|setw|set-option|bind|bind-key|unbind|if|for|printf|cd|case|esac|done|fi)(\b.*)$/);
  if (m)
    return (
      <>
        {m[1]}
        <span className="text-ctp-mauve">{m[2]}</span>
        {m[3]}
      </>
    );
  return <>{text}</>;
}

export function FileViewer({ files }: { files: File[] }) {
  const [active, setActive] = useState(0);
  const file = files[active];
  const lines = file.content.replace(/\n$/, "").split("\n");

  return (
    <div className="overflow-hidden rounded-xl border border-fg/[0.08]">
      <div className="flex flex-wrap items-center gap-1 border-b border-fg/[0.06] bg-ctp-mantle/40 px-2 py-1.5">
        {files.map((f, i) => (
          <button
            key={f.target}
            type="button"
            onClick={() => setActive(i)}
            className={`rounded-md px-2.5 py-1 font-mono text-xs transition-colors ${
              i === active ? "bg-fg/[0.08] text-ctp-text" : "text-ctp-overlay1 hover:text-ctp-text"
            }`}
          >
            {f.name}
          </button>
        ))}
        <div className="ml-auto flex items-center">
          <CopyButton text={file.content} />
          <DownloadButton text={file.content} filename={file.name} />
        </div>
      </div>
      <div className="flex items-center justify-between px-4 pt-3 text-[11px] text-ctp-overlay0">
        <span>
          destino <span className="font-mono text-ctp-subtext0">{file.target}</span>
          {file.executable && <span> · chmod +x</span>}
        </span>
        <span>{lines.length} líneas</span>
      </div>
      <pre key={file.target} className="max-h-[480px] animate-rise overflow-auto px-4 py-3 font-mono text-[12px] leading-[1.7]">
        {lines.map((l, i) => (
          <div key={i} className="flex">
            <span className="w-10 shrink-0 pr-4 text-right text-ctp-overlay0/60 select-none">{i + 1}</span>
            <span className="whitespace-pre">
              <Line text={l} />
            </span>
          </div>
        ))}
      </pre>
    </div>
  );
}

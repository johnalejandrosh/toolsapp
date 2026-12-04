"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icons";

export function CopyButton({ text, label = "Copiar", className = "" }: { text: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1200);
      }}
      className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-ctp-overlay1 transition-colors hover:bg-fg/[0.05] hover:text-ctp-text ${className}`}
    >
      <Icon name={copied ? "check" : "copy"} className={`size-3.5 ${copied ? "text-ctp-green" : ""}`} />
      {copied ? "Copiado" : label}
    </button>
  );
}

export function DownloadButton({ text, filename, label = "Descargar" }: { text: string; filename: string; label?: string }) {
  return (
    <button
      type="button"
      onClick={() => {
        const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
      }}
      className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-ctp-overlay1 transition-colors hover:bg-fg/[0.05] hover:text-ctp-text"
    >
      <Icon name="download" className="size-3.5" />
      {label}
    </button>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { FOCUS_BINDING_EVENT, sendKeysToTerminal } from "@/components/os/events";
import { Icon } from "@/components/ui/icons";
import { KeyCombo } from "@/components/ui/kbd";
import { bindings, categories, type Binding, type CategoryId } from "@/data/tmux";

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

function sequenceFor(b: Binding): string[] | null {
  const key = b.match[0];
  if (!key) return null;
  if (b.table === "copy") return ["C-a", "Enter", ...(b.id === "copy-y" ? ["v"] : []), key];
  return b.prefix ? ["C-a", key] : [key];
}

export function BindingsExplorer() {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<CategoryId | "all">("all");
  const [flash, setFlash] = useState<{ id: string; n: number } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  // Destello cuando la búsqueda global enfoca un atajo
  useEffect(() => {
    const onFocus = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      setQuery("");
      setCat("all");
      requestAnimationFrame(() => {
        document.getElementById(`bind-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
        setFlash({ id, n: Date.now() });
      });
    };
    window.addEventListener(FOCUS_BINDING_EVENT, onFocus);
    const hash = window.location.hash.match(/^#bind-(.+)$/);
    if (hash) onFocus(new CustomEvent(FOCUS_BINDING_EVENT, { detail: hash[1] }));
    return () => {
      window.removeEventListener(FOCUS_BINDING_EVENT, onFocus);
    };
  }, []);

  const filtered = useMemo(() => {
    const terms = normalize(query.trim()).split(/\s+/).filter(Boolean);
    return bindings.filter((b) => {
      if (cat !== "all" && b.category !== cat) return false;
      if (!terms.length) return true;
      const h = normalize(`${b.action} ${b.command} ${b.keys.join(" ")} ${b.match.join(" ")}`);
      return terms.every((t) => h.includes(t));
    });
  }, [query, cat]);

  const copy = (b: Binding) => {
    navigator.clipboard?.writeText(b.command);
    setCopied(b.id);
    setTimeout(() => setCopied((c) => (c === b.id ? null : c)), 1200);
  };

  const tabs: { id: CategoryId | "all"; label: string }[] = [{ id: "all", label: "Todos" }, ...categories];

  return (
    <div>
      {/* Controles */}
      <div className="sticky top-11 z-20 flex flex-col gap-3 bg-ink/95 py-2 backdrop-blur @xl:flex-row @xl:items-center">
        <label className="flex h-9 flex-1 items-center gap-2.5 border-b border-fg/[0.08] transition-colors focus-within:border-ctp-mauve/60">
          <Icon name="search" className="size-4 text-ctp-overlay0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar…"
            className="h-full flex-1 bg-transparent text-sm outline-none placeholder:text-ctp-overlay0"
          />
        </label>
        <div className="flex gap-1 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setCat(t.id)}
              className={`shrink-0 rounded-md px-2.5 py-1 text-xs transition-colors ${
                cat === t.id ? "bg-fg/[0.08] text-ctp-text light:bg-ctp-mauve/10 light:text-ctp-mauve" : "text-ctp-overlay1 hover:text-ctp-text"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Lista */}
      {filtered.length === 0 ? (
        <p className="py-12 text-center text-sm text-ctp-overlay1">Sin resultados.</p>
      ) : (
        <ul className="mt-2 divide-y divide-fg/[0.04]">
          {filtered.map((b) => {
            const isFlash = flash?.id === b.id;
            const seq = sequenceFor(b);
            return (
              <li
                id={`bind-${b.id}`}
                key={isFlash ? `${b.id}-${flash.n}` : b.id}
                className={`group grid scroll-mt-40 grid-cols-1 items-center gap-x-6 gap-y-1.5 rounded-lg px-2 py-3 transition-colors hover:bg-fg/[0.02] @2xl:grid-cols-[170px_1fr_auto] ${
                  isFlash ? "animate-flash" : ""
                }`}
              >
                <KeyCombo prefix={b.prefix} keys={b.keys} size="sm" />
                <p className="text-sm text-ctp-subtext1">
                  {b.action}
                  {b.repeat && <span className="ml-2 text-xs text-ctp-overlay0">↻</span>}
                </p>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => copy(b)}
                    title="Copiar comando"
                    className="flex max-w-[260px] items-center gap-2 rounded-md px-2 py-1 font-mono text-[11px] text-ctp-overlay0 transition-colors hover:text-ctp-text"
                  >
                    <span className="truncate">{copied === b.id ? "copiado" : b.command}</span>
                    <Icon name={copied === b.id ? "check" : "copy"} className={`size-3 shrink-0 ${copied === b.id ? "text-ctp-green" : "opacity-0 group-hover:opacity-100"}`} />
                  </button>
                  {seq && (
                    <button
                      type="button"
                      onClick={() => sendKeysToTerminal(seq)}
                      title="Probar en la Terminal (Alpine Linux)"
                      aria-label="Probar en la Terminal"
                      className="grid size-6 place-items-center rounded-md text-ctp-overlay0 opacity-0 transition-all group-hover:opacity-100 hover:text-ctp-mauve focus-visible:opacity-100 "
                    >
                      <Icon name="bolt" className="size-3.5" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

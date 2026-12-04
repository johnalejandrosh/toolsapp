"use client";

import "@xterm/xterm/css/xterm.css";
import { useEffect, useRef, useState } from "react";
import type { V86 as V86Type } from "v86";
import { KEYS_EVENT, notify, takePendingKeys } from "@/components/os/events";
import { Icon } from "@/components/ui/icons";
import vm from "../../../linux/vm-config.json";
import { describeKeys, tmuxKeyToBytes } from "./keys";

/**
 * Alpine Linux real dentro del navegador: v86 emula un PC x86 traduciendo su código a
 * WebAssembly. La consola serie (ttyS0) se conecta a xterm.js; un segundo puerto (ttyS1)
 * es el canal de control con el agente del sistema (tamaño de la terminal y hora).
 * Se restaura un snapshot con tmux ya abierto, así que aparece en 1-2 s.
 */

type Phase = { kind: "loading"; label: string; progress: number | null } | { kind: "running" } | { kind: "error"; message: string };

// Catppuccin Mocha, la paleta de tu tmux
const THEME = {
  background: "#1e1e2e",
  foreground: "#cdd6f4",
  cursor: "#f5e0dc",
  cursorAccent: "#1e1e2e",
  selectionBackground: "#585b7066",
  black: "#45475a",
  red: "#f38ba8",
  green: "#a6e3a1",
  yellow: "#f9e2af",
  blue: "#89b4fa",
  magenta: "#f5c2e7",
  cyan: "#94e2d5",
  white: "#bac2de",
  brightBlack: "#585b70",
  brightRed: "#f38ba8",
  brightGreen: "#a6e3a1",
  brightYellow: "#f9e2af",
  brightBlue: "#89b4fa",
  brightMagenta: "#f5c2e7",
  brightCyan: "#94e2d5",
  brightWhite: "#a6adc8",
};

const MB = 1024 * 1024;

function decodeBase64Utf8(b64: string) {
  const bin = atob(b64);
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function LinuxTerminal() {
  const hostRef = useRef<HTMLDivElement>(null);
  const focusRef = useRef<() => void>(() => {});
  const [phase, setPhase] = useState<Phase>({ kind: "loading", label: "Preparando la máquina virtual…", progress: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let disposed = false;
    let emulator: V86Type | null = null;
    const cleanups: (() => void)[] = [];

    (async () => {
      const [{ Terminal }, { FitAddon }] = await Promise.all([import("@xterm/xterm"), import("@xterm/addon-fit")]);
      // libv86 se sirve desde /public (mismo build con el que se generó el snapshot)
      const { V86 } = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ "/v86/libv86.mjs" as string)) as typeof import("v86");
      if (disposed || !hostRef.current) return;

      const mono = getComputedStyle(document.body).getPropertyValue("--font-geist-mono").trim() || "monospace";
      // xterm mide la celda al abrir: las fuentes deben estar cargadas antes
      await Promise.all([document.fonts.load(`13px ${mono}`), document.fonts.load('13px "Toolbox Symbols"', "\ue0b6")]).catch(() => {});
      if (disposed || !hostRef.current) return;
      const term = new Terminal({
        fontFamily: `${mono}, "Toolbox Symbols", monospace`,
        fontSize: 13,
        lineHeight: 1.15,
        cursorBlink: true,
        macOptionIsMeta: true,
        allowProposedApi: true,
        scrollback: 0,
        theme: THEME,
      });
      const fit = new FitAddon();
      term.loadAddon(fit);
      term.open(hostRef.current);
      fit.fit();
      focusRef.current = () => term.focus();
      cleanups.push(() => term.dispose());

      // Tras usar los controles de la ventana (maximizar, mover…) el teclado vuelve a la terminal
      const win = hostRef.current.closest(".os-window");
      const refocus = (e: Event) => {
        if (!(e.target as HTMLElement).closest("input, textarea")) window.setTimeout(() => term.focus(), 0);
      };
      win?.addEventListener("pointerup", refocus);
      cleanups.push(() => win?.removeEventListener("pointerup", refocus));

      // Portapapeles: tmux (set-clipboard on) envía OSC 52 al copiar
      term.parser.registerOscHandler(52, (data) => {
        const b64 = data.slice(data.indexOf(";") + 1);
        if (!b64 || b64 === "?") return true;
        navigator.clipboard?.writeText(decodeBase64Utf8(b64)).then(() => notify("Copiado al portapapeles"), () => {});
        return true;
      });

      emulator = new V86({
        wasm_path: "/v86/v86.wasm",
        memory_size: vm.memoryMB * MB,
        vga_memory_size: vm.vgaMemoryMB * MB,
        bios: { url: "/v86/seabios.bin" },
        vga_bios: { url: "/v86/vgabios.bin" },
        filesystem: { baseurl: "/linux/flat/", basefs: "/linux/fs.json" },
        bzimage_initrd_from_filesystem: true,
        cmdline: vm.cmdline,
        initial_state: { url: "/linux/state.bin.zst" },
        uart1: true,
        autostart: true,
        disable_keyboard: true,
        disable_mouse: true,
        disable_speaker: true,
      });
      const emu = emulator;

      // Canal de control (ttyS1)
      const control = (line: string) => emu.serial_send_bytes(1, new TextEncoder().encode(line + "\n"));
      const syncSize = (nudge = false) => {
        if (nudge) control(`size ${term.rows} ${term.cols - 1}`);
        control(`size ${term.rows} ${term.cols}`);
      };
      const syncTime = () => control(`time ${Math.floor(Date.now() / 1000)}`);

      // Salida de la consola: se agrupa por frame para no saturar xterm
      let pending: number[] = [];
      let raf = 0;
      const flush = () => {
        raf = 0;
        term.write(new Uint8Array(pending));
        pending = [];
      };
      emu.add_listener("serial0-output-byte", (b: number) => {
        pending.push(b);
        if (!raf) raf = requestAnimationFrame(flush);
      });
      cleanups.push(() => cancelAnimationFrame(raf));

      let agentLine = "";
      emu.add_listener("serial1-output-byte", (b: number) => {
        agentLine += String.fromCharCode(b);
        if (agentLine.endsWith("\n")) {
          // Arranque en frío (sin snapshot): el agente avisa cuando está listo
          if (agentLine.includes("ready")) {
            syncTime();
            syncSize(true);
          }
          agentLine = "";
        }
      });

      emu.add_listener("download-progress", (e: { file_name: string; loaded: number; total: number; lengthComputable: boolean }) => {
        if (!/state|wasm|bios/.test(e.file_name)) return;
        setPhase({
          kind: "loading",
          label: /state/.test(e.file_name) ? "Descargando Alpine Linux…" : "Cargando el emulador…",
          progress: e.lengthComputable && e.total ? e.loaded / e.total : null,
        });
      });

      // "Probar" desde Atajos: teclas reales al tmux, con una pausa entre cada una
      let running = false;
      const playPending = () => {
        const seq = running ? takePendingKeys() : null;
        if (!seq) return;
        term.focus();
        notify(`Enviado a tmux: ${describeKeys(seq)}`);
        seq.forEach((k, i) => window.setTimeout(() => !disposed && emu.serial0_send(tmuxKeyToBytes(k)), 180 * i));
      };
      window.addEventListener(KEYS_EVENT, playPending);
      cleanups.push(() => window.removeEventListener(KEYS_EVENT, playPending));

      emu.add_listener("emulator-started", () => {
        if (disposed) return;
        running = true;
        setPhase({ kind: "running" });
        // Tras restaurar, el reloj quedó en el momento del snapshot y tmux necesita redibujar
        syncTime();
        syncSize(true);
        term.focus();
        window.setTimeout(playPending, 500);
      });

      term.onData((d) => emu.serial0_send(d));
      term.onResize(() => syncSize());

      let t = 0;
      const ro = new ResizeObserver(() => {
        clearTimeout(t);
        t = window.setTimeout(() => {
          if (hostRef.current?.offsetWidth) fit.fit();
        }, 60);
      });
      ro.observe(hostRef.current);
      cleanups.push(() => ro.disconnect());
    })().catch((err: unknown) => {
      if (disposed) return;
      console.error(err);
      setPhase({ kind: "error", message: err instanceof Error ? err.message : String(err) });
    });

    return () => {
      disposed = true;
      cleanups.forEach((fn) => fn());
      emulator?.destroy().catch(() => {});
    };
  }, [attempt]);


  return (
    <div className="absolute inset-0 bg-[#1e1e2e]" onMouseDown={() => focusRef.current()}>
      <div ref={hostRef} className={`absolute inset-0 m-2 transition-opacity duration-300 ${phase.kind === "running" ? "opacity-100" : "opacity-0"}`} />

      {phase.kind === "loading" && (
        <div className="absolute inset-0 grid animate-fade place-items-center text-[#cdd6f4]">
          <div className="flex w-64 flex-col items-center text-center">
            <AlpineMark />
            <p className="mt-4 text-[13px] font-medium">{phase.label}</p>
            <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-white/10">
              {phase.progress === null ? (
                <span className="block h-full w-1/3 rounded-full bg-[#89b4fa]" style={{ animation: "boot-bar 1.1s ease-in-out infinite" }} />
              ) : (
                <span className="block h-full rounded-full bg-[#89b4fa] transition-[width] duration-200" style={{ width: `${Math.round(phase.progress * 100)}%` }} />
              )}
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-[#9399b2]">
              Linux real en WebAssembly. La primera vez descarga ~25 MB; después queda en caché.
            </p>
          </div>
        </div>
      )}

      {phase.kind === "error" && (
        <div className="absolute inset-0 grid place-items-center p-6 text-center text-[#cdd6f4]">
          <div className="max-w-sm">
            <p className="text-sm font-medium">No se pudo arrancar Alpine Linux</p>
            <p className="mt-1 font-mono text-xs break-words text-[#9399b2]">{phase.message}</p>
            <div className="mt-4 flex justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPhase({ kind: "loading", label: "Reintentando…", progress: null });
                  setAttempt((a) => a + 1);
                }}
                className="flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-medium hover:bg-white/15"
              >
                <Icon name="reset" className="size-3.5" />
                Reintentar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Montaña estilizada (guiño a Alpine, dibujo propio). */
function AlpineMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-12" aria-hidden>
      <circle cx="24" cy="24" r="22" fill="#89b4fa" opacity="0.15" />
      <path d="M8 33 19 17l6 8 4-5 11 13z" fill="#89b4fa" />
      <path d="m19 17 3.2 4.6-3.2-1.6-3 2z" fill="#cdd6f4" />
    </svg>
  );
}

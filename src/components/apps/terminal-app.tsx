"use client";

import { LinuxTerminal } from "@/components/linux/linux-terminal";

/** Terminal: Alpine Linux real corriendo en el navegador (v86 + WebAssembly) con tu tmux. */
export function TerminalApp() {
  return <LinuxTerminal />;
}

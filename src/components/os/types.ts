import type { Dotfile, Dependency } from "@/lib/tmux-dotfiles";

/** Datos generados en el servidor (build) que necesitan las apps. */
export type OsData = {
  host: string;
  files: Dotfile[];
  dependencies: Dependency[];
  agentMarkdown: string;
  originPlaceholder: string;
};

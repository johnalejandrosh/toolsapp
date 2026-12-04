import { hostname } from "node:os";
import type { OsData } from "@/components/os/types";
import { agentBindings } from "@/data/tmux";
import { buildAgentPrompt, dependencies, ORIGIN_PLACEHOLDER, readDotfiles } from "@/lib/tmux-dotfiles";

/** Datos del servidor que comparten ambas versiones (escritorio y web). */
export function getOsData(): OsData {
  const files = readDotfiles();
  return {
    host: hostname().split(".")[0].toLowerCase(),
    files,
    dependencies,
    agentMarkdown: buildAgentPrompt(files, agentBindings()),
    originPlaceholder: ORIGIN_PLACEHOLDER,
  };
}

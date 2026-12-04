"use client";

import { useState } from "react";
import type { OsData } from "@/components/os/types";
import { AgentPrompt } from "@/components/tmux/agent-prompt";
import { FileViewer } from "@/components/tmux/file-viewer";
import { InstallCommand } from "@/components/tmux/install-command";
import { CopyButton } from "@/components/ui/copy-button";
import { AppTabs, Group } from "./app-ui";

type Tab = "instalar" | "agente" | "archivos" | "manual";

const manualSteps = [
  { title: "Instala tmux y las herramientas de los popups", cmd: "brew install tmux fzf zoxide lazygit btop" },
  { title: "Instala la Nerd Font y elígela en tu terminal", cmd: "brew install --cask font-meslo-lg-nerd-font" },
  { title: "Crea la carpeta de scripts", cmd: "mkdir -p ~/.tmux/scripts" },
  { title: "Copia los archivos (pestaña Archivos) y dales permisos", cmd: "chmod +x ~/.tmux/scripts/*.sh" },
  { title: "Activa zoxide en tu shell (para C-a o)", cmd: `echo 'eval "$(zoxide init zsh)"' >> ~/.zshrc` },
  { title: "Arranca tmux (o recarga si ya estaba abierto)", cmd: "tmux new -s main" },
];

export function ReplicarApp({ data }: { data: OsData }) {
  const [tab, setTab] = useState<Tab>("instalar");
  const totalLines = data.files.reduce((n, f) => n + f.content.split("\n").length, 0);

  return (
    <div>
      <AppTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "instalar", label: "Instalar", icon: "download" },
          { id: "agente", label: "Con un agente", icon: "sparkle" },
          { id: "archivos", label: "Archivos", icon: "copy" },
          { id: "manual", label: "Manual", icon: "cursor" },
        ]}
      />

      <div key={tab} className="mx-auto max-w-3xl animate-fade px-6 py-6">
        {tab === "instalar" && (
          <>
            <p className="mb-5 text-sm leading-relaxed text-ctp-overlay1">
              Tu config son {data.files.length} archivos ({totalLines} líneas) y algunas herramientas externas. No usas plugins (TPM): tema, status bar
              animada y popups son nativos de tmux más tus scripts.
            </p>
            <Group title="Un comando" description="Instala dependencias, hace backup, escribe los archivos, adapta el portapapeles en Linux y recarga tmux.">
              <div className="p-4">
                <InstallCommand />
              </div>
            </Group>
            <Group title="Qué necesita">
              {data.dependencies.map((d) => (
                <div key={d.name} className="grid grid-cols-1 gap-x-4 gap-y-0.5 border-b border-fg/[0.06] px-4 py-2.5 last:border-b-0 @xl:grid-cols-[150px_1fr]">
                  <p className="text-[13.5px] font-medium">
                    {d.name}
                    {d.required && <span className="ml-2 text-[10px] font-normal text-accent">requerido</span>}
                  </p>
                  <div>
                    <p className="text-[13px] text-ctp-overlay1">{d.role}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-ctp-overlay0">{d.brew}</p>
                  </div>
                </div>
              ))}
            </Group>
          </>
        )}

        {tab === "agente" && (
          <>
            <p className="mb-5 text-sm leading-relaxed text-ctp-overlay1">
              Un Markdown con todo: objetivo, reglas, dependencias, tus archivos completos, adaptaciones por plataforma y verificación. Pégalo en Claude
              Code, Codex, Cursor o tu agente favorito y dile <span className="text-ctp-subtext1">“sigue estas instrucciones”</span>.
            </p>
            <AgentPrompt markdown={data.agentMarkdown} placeholder={data.originPlaceholder} />
          </>
        )}

        {tab === "archivos" && <FileViewer files={data.files} />}

        {tab === "manual" && (
          <>
            <Group title="Paso a paso">
              {manualSteps.map((s, i) => (
                <div key={s.cmd} className="flex gap-3 border-b border-fg/[0.06] px-4 py-3 last:border-b-0">
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-accent font-mono text-[11px] text-white">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px]">{s.title}</p>
                    <div className="mt-1 flex items-center gap-2">
                      <code className="min-w-0 flex-1 truncate font-mono text-[12px] text-ctp-subtext0">{s.cmd}</code>
                      <CopyButton text={s.cmd} label="" />
                    </div>
                  </div>
                </div>
              ))}
            </Group>
            <p className="mb-6 px-1 text-xs leading-relaxed text-ctp-overlay1">
              En Linux usa tu gestor de paquetes y cambia <span className="font-mono">&quot;pbcopy&quot;</span> por{" "}
              <span className="font-mono">&quot;wl-copy&quot;</span> o <span className="font-mono">&quot;xclip -selection clipboard&quot;</span> en{" "}
              <span className="font-mono">~/.tmux.conf</span>.
            </p>
            <Group title="Mantenerlo al día" description="Todo esto se genera desde dotfiles/tmux/ del proyecto. Tras editar tu ~/.tmux.conf, sincroniza:">
              <div className="flex items-center gap-3 px-4 py-2.5">
                <code className="flex-1 font-mono text-[13px]">pnpm tmux:sync</code>
                <CopyButton text="pnpm tmux:sync" />
              </div>
            </Group>
          </>
        )}
      </div>
    </div>
  );
}

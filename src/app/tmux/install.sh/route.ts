import { buildInstallScript } from "@/lib/tmux-dotfiles";

// Instalador de tu config de tmux. Se prerenderiza en build desde dotfiles/tmux.
// En otra máquina: curl -fsSL http://<esta-máquina>:<puerto>/tmux/install.sh | bash
export function GET() {
  return new Response(buildInstallScript(), {
    headers: {
      "content-type": "text/x-shellscript; charset=utf-8",
      "content-disposition": 'inline; filename="install.sh"',
    },
  });
}

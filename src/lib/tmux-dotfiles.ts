import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * Lee la copia versionada de tu config (dotfiles/tmux, refrescada con `npm run tmux:sync`)
 * y genera un instalador autocontenido. Lecturas síncronas → la página y el
 * route handler se prerenderizan en build.
 */
export type Dotfile = {
  /** Ruta destino en la máquina nueva. */
  target: string;
  name: string;
  content: string;
  executable: boolean;
};

const ROOT = join(process.cwd(), "dotfiles", "tmux");

export function readDotfiles(): Dotfile[] {
  const files: Dotfile[] = [
    { target: "~/.tmux.conf", name: "tmux.conf", content: readFileSync(join(ROOT, "tmux.conf"), "utf8"), executable: false },
  ];
  const scriptsDir = join(ROOT, "scripts");
  if (existsSync(scriptsDir)) {
    for (const f of readdirSync(scriptsDir).sort()) {
      files.push({
        target: `~/.tmux/scripts/${f}`,
        name: f,
        content: readFileSync(join(scriptsDir, f), "utf8"),
        executable: true,
      });
    }
  }
  return files;
}

export type Dependency = {
  name: string;
  role: string;
  required: boolean;
  brew: string;
  linux: string;
};

export const dependencies: Dependency[] = [
  { name: "tmux ≥ 3.4", role: "Base. Tu config usa hyperlinks, popups y pane-border-indicators.", required: true, brew: "brew install tmux", linux: "apt install tmux" },
  { name: "fzf", role: "Popups de sesiones (⌃A s) y proyectos (⌃A o).", required: false, brew: "brew install fzf", linux: "apt install fzf" },
  { name: "zoxide", role: "Lista de proyectos en ⌃A o. Necesita el hook en tu shell.", required: false, brew: "brew install zoxide", linux: "apt install zoxide" },
  { name: "lazygit", role: "Popup ⌃A g.", required: false, brew: "brew install lazygit", linux: "ver github.com/jesseduffield/lazygit" },
  { name: "btop", role: "Popup ⌃A b.", required: false, brew: "brew install btop", linux: "apt install btop" },
  { name: "Meslo LG Nerd Font", role: "Íconos de la status bar. Selecciónala en tu terminal.", required: false, brew: "brew install --cask font-meslo-lg-nerd-font", linux: "nerdfonts.com → Meslo" },
  { name: "pbcopy", role: "Copiar en copy-mode (y). En Linux se cambia por wl-copy o xclip.", required: false, brew: "incluido en macOS", linux: "apt install xclip" },
];

function heredoc(path: string, content: string, delimiter: string) {
  if (content.split("\n").some((l) => l.trim() === delimiter)) {
    throw new Error(`El contenido de ${path} contiene el delimitador ${delimiter}`);
  }
  const body = content.endsWith("\n") ? content : `${content}\n`;
  return `cat > "${path}" <<'${delimiter}'\n${body}${delimiter}\n`;
}

export function buildInstallScript(files: Dotfile[] = readDotfiles()): string {
  const writes = files
    .map((f, i) => {
      const path = f.target.replace(/^~/, "$HOME");
      return `${heredoc(path, f.content, `TOOLBOX_EOF_${i}`)}${f.executable ? `chmod +x "${path}"\n` : ""}ok "${f.target}"\n`;
    })
    .join("\n");

  return `#!/usr/bin/env bash
# ╭──────────────────────────────────────────────────────────╮
# │  toolbox · instalador de tu config de tmux               │
# ╰──────────────────────────────────────────────────────────╯
# Uso:
#   curl -fsSL <url>/tmux/install.sh | bash
#   curl -fsSL <url>/tmux/install.sh | bash -s -- --no-deps
#   bash install.sh [--no-deps] [--no-font]
#
#   --no-deps   no instala paquetes (solo escribe la config)
#   --no-font   no instala la Nerd Font
#
# Hace backup de ~/.tmux.conf y ~/.tmux/scripts antes de sobrescribir.
set -euo pipefail

NO_DEPS=0
NO_FONT=0
for arg in "$@"; do
  case "$arg" in
    --no-deps) NO_DEPS=1 ;;
    --no-font) NO_FONT=1 ;;
    -h|--help) sed -n '2,15p' "$0" 2>/dev/null || true; exit 0 ;;
  esac
done

title() { printf '\\n\\033[1;38;2;203;166;247m▸ %s\\033[0m\\n' "$*"; }
ok()    { printf '  \\033[32m✓\\033[0m %s\\n' "$*"; }
warn()  { printf '  \\033[33m!\\033[0m %s\\n' "$*"; }

OS="$(uname -s)"
TS="$(date +%Y%m%d-%H%M%S)"

# ── 1. Dependencias ──────────────────────────────────────────
if [ "$NO_DEPS" = 0 ]; then
  title "Dependencias"
  if [ "$OS" = "Darwin" ]; then
    if command -v brew >/dev/null 2>&1; then
      brew install tmux fzf zoxide lazygit btop || warn "brew install falló en algún paquete"
      if [ "$NO_FONT" = 0 ]; then
        brew install --cask font-meslo-lg-nerd-font || warn "no se pudo instalar la Nerd Font"
      fi
    else
      warn "Homebrew no encontrado → https://brew.sh (o usa --no-deps)"
    fi
  elif command -v apt-get >/dev/null 2>&1; then
    sudo apt-get update -y && sudo apt-get install -y tmux fzf zoxide btop xclip || warn "apt-get falló en algún paquete"
  elif command -v dnf >/dev/null 2>&1; then
    sudo dnf install -y tmux fzf zoxide btop xclip || warn "dnf falló en algún paquete"
  elif command -v pacman >/dev/null 2>&1; then
    sudo pacman -S --needed --noconfirm tmux fzf zoxide lazygit btop wl-clipboard || warn "pacman falló en algún paquete"
  else
    warn "Gestor de paquetes no reconocido: instala tmux, fzf, zoxide, lazygit y btop a mano"
  fi
  command -v lazygit >/dev/null 2>&1 || warn "lazygit no está instalado → https://github.com/jesseduffield/lazygit#installation"
fi

# ── 2. Versión de tmux ───────────────────────────────────────
if command -v tmux >/dev/null 2>&1; then
  V="$(tmux -V | grep -oE '[0-9]+\\.[0-9]+' | head -1)"
  if awk -v v="$V" 'BEGIN { exit !(v >= 3.4) }'; then
    ok "tmux $V"
  else
    warn "tmux $V < 3.4: algunas opciones (hyperlinks, popups) pueden dar error"
  fi
else
  warn "tmux no está instalado"
fi

# ── 3. Backup ────────────────────────────────────────────────
title "Backup"
if [ -e "$HOME/.tmux.conf" ]; then
  cp "$HOME/.tmux.conf" "$HOME/.tmux.conf.backup-$TS" && ok "~/.tmux.conf.backup-$TS"
fi
if [ -d "$HOME/.tmux/scripts" ]; then
  cp -R "$HOME/.tmux/scripts" "$HOME/.tmux/scripts.backup-$TS" && ok "~/.tmux/scripts.backup-$TS"
fi

# ── 4. Archivos ──────────────────────────────────────────────
title "Archivos"
mkdir -p "$HOME/.tmux/scripts"

${writes}
# ── 5. Portapapeles en Linux (pbcopy → wl-copy / xclip) ─────
if [ "$OS" != "Darwin" ]; then
  if command -v wl-copy >/dev/null 2>&1; then CLIP="wl-copy"
  elif command -v xclip >/dev/null 2>&1; then CLIP="xclip -selection clipboard"
  else CLIP=""; fi
  if [ -n "$CLIP" ]; then
    sed -i.bak "s|\\"pbcopy\\"|\\"$CLIP\\"|g" "$HOME/.tmux.conf" && rm -f "$HOME/.tmux.conf.bak"
    ok "copy-mode usa $CLIP"
  else
    warn "sin wl-copy ni xclip: 'y' en copy-mode no llegará al portapapeles"
  fi
fi

# ── 6. Shell ─────────────────────────────────────────────────
title "Shell"
RC="$HOME/.zshrc"; case "\${SHELL:-}" in */bash) RC="$HOME/.bashrc" ;; esac
SH_NAME="$(basename "\${SHELL:-zsh}")"
if command -v zoxide >/dev/null 2>&1 && ! grep -q "zoxide init" "$RC" 2>/dev/null; then
  printf '\\n# zoxide (usado por el popup de proyectos de tmux)\\neval "$(zoxide init %s)"\\n' "$SH_NAME" >> "$RC"
  ok "hook de zoxide agregado a $RC"
else
  ok "zoxide ya configurado"
fi

# ── 7. Recargar si tmux está corriendo ───────────────────────
if tmux info >/dev/null 2>&1; then
  tmux source-file "$HOME/.tmux.conf" && ok "config recargada en el servidor tmux activo"
fi

title "Listo"
echo "  • Pon 'MesloLGS Nerd Font' como fuente de tu terminal para ver los íconos."
echo "  • Abre una shell nueva y ejecuta: tmux new -s main"
echo "  • Prefijo: Ctrl+a"
`;
}

// ── Prompt para agentes de código ────────────────────────────────────────
export const ORIGIN_PLACEHOLDER = "{{TOOLBOX_ORIGIN}}";

/** Cerca de código que no choque con backticks dentro del contenido. */
function fence(content: string, lang: string) {
  const longest = Math.max(2, ...(content.match(/`+/g) ?? []).map((m) => m.length));
  const f = "`".repeat(longest + 1);
  return `${f}${lang}\n${content.replace(/\n$/, "")}\n${f}`;
}

/**
 * Markdown autocontenido para pegarle a cualquier agente (Claude Code, Codex,
 * Cursor, Copilot…): objetivo, reglas, dependencias, archivos completos,
 * adaptaciones por plataforma y verificación.
 */
export function buildAgentPrompt(
  files: Dotfile[] = readDotfiles(),
  customBindings: { keys: string; action: string }[] = [],
): string {
  const depsTable = [
    "| Herramienta | Para qué | macOS | Linux |",
    "| --- | --- | --- | --- |",
    ...dependencies.map((d) => `| ${d.name}${d.required ? " **(requerido)**" : ""} | ${d.role} | \`${d.brew}\` | ${d.linux.startsWith("apt") ? `\`${d.linux}\`` : d.linux} |`),
  ].join("\n");

  const fileSections = files
    .map(
      (f) =>
        `### \`${f.target}\`${f.executable ? " — ejecutable (`chmod +x`)" : ""}\n\n${fence(f.content, f.name.endsWith(".sh") ? "bash" : "tmux")}`,
    )
    .join("\n\n");

  const bindingsList = customBindings.map((b) => `- \`${b.keys}\` — ${b.action}`).join("\n");

  return `# Replicar mi configuración de tmux

> **Para el agente:** este documento contiene todo lo necesario para dejar tmux en esta
> máquina exactamente igual que en mi máquina de origen. Léelo completo antes de actuar,
> sigue los pasos en orden y al final dame un resumen de lo que hiciste.

## Objetivo

Configurar tmux con:

- Prefijo \`C-a\` (en lugar de \`C-b\`), índices desde 1, historial de 50 000 líneas.
- Tema **Catppuccin Mocha**: status bar arriba con píldoras redondeadas, indicador de modo
  (PREFIX / COPY / SYNC), spinner animado, rama git, hora, fecha y host.
- Splits intuitivos (\`|\` \`-\` \`\\\` \`_\`), navegación con \`Alt+flechas\` y \`hjkl\`, resize con \`HJKL\`.
- Copy-mode estilo vi que copia al portapapeles del sistema.
- Popups flotantes: selector de sesiones (fzf), proyectos (zoxide), scratch (\`Alt+g\`), lazygit y btop.

**No se usan plugins (TPM).** Todo es configuración nativa de tmux más 3 scripts propios.

## Reglas

1. **Haz backup** de \`~/.tmux.conf\` y \`~/.tmux/scripts/\` (si existen) con sufijo de fecha antes de sobrescribir.
2. Copia los archivos **exactamente** como están abajo. Solo cambia lo indicado en "Adaptaciones por plataforma".
3. **Pide confirmación** antes de instalar paquetes o usar \`sudo\`.
4. No toques otras configuraciones del sistema salvo añadir el hook de zoxide al rc de la shell.
5. Si algo falla, no improvises cambios a la config: repórtalo con el error exacto.

## 1. Detecta el entorno

- Sistema operativo y gestor de paquetes (\`brew\`, \`apt\`, \`dnf\`, \`pacman\`…).
- Versión de tmux: \`tmux -V\` → debe ser **≥ 3.4**.
- Shell del usuario: \`echo $SHELL\` (zsh o bash).
- En Linux: ¿Wayland (\`$WAYLAND_DISPLAY\`) o X11?

## 2. Instala las dependencias

${depsTable}

En macOS, todo de una vez:

\`\`\`bash
brew install tmux fzf zoxide lazygit btop
brew install --cask font-meslo-lg-nerd-font
\`\`\`

## 3. Crea los archivos

\`\`\`bash
mkdir -p ~/.tmux/scripts
\`\`\`

${fileSections}

Después:

\`\`\`bash
chmod +x ~/.tmux/scripts/*.sh
\`\`\`

## 4. Adaptaciones por plataforma

- **Linux — portapapeles:** en \`~/.tmux.conf\` reemplaza \`"pbcopy"\` por \`"wl-copy"\` (Wayland)
  o \`"xclip -selection clipboard"\` (X11), e instala el paquete correspondiente.
- **tmux < 3.4:** actualízalo. Si no es posible, avísame: \`terminal-features\` con \`hyperlinks\`
  requiere 3.4 y \`pane-border-indicators\` / \`popup-border-*\` requieren 3.3.
- **zoxide:** añade al rc de la shell (si no está ya) \`eval "$(zoxide init zsh)"\` (o \`bash\`).
- **Fuente:** recuérdame poner *MesloLGS Nerd Font* (o cualquier Nerd Font) en mi terminal;
  sin ella los íconos de la status bar se ven como cuadros.

## 5. Verifica

\`\`\`bash
# La config carga sin errores en un servidor aislado
tmux -L verify -f ~/.tmux.conf new-session -d -s check && echo "config OK"
tmux -L verify show -gv prefix          # → C-a
tmux -L verify show -gv status-position # → top
tmux -L verify kill-server

# Scripts y dependencias
test -x ~/.tmux/scripts/git.sh && test -x ~/.tmux/scripts/pulse.sh && test -x ~/.tmux/scripts/typewriter.sh && echo "scripts OK"
for c in tmux fzf zoxide lazygit btop; do command -v "$c" >/dev/null && echo "✓ $c" || echo "✗ $c"; done
\`\`\`

Si ya hay un servidor tmux corriendo, recarga con \`tmux source-file ~/.tmux.conf\`.

## 6. Atajos que deberían funcionar

Notación tmux: \`C-\` = Ctrl, \`M-\` = Alt/Option, \`S-\` = Shift; mayúscula = con Shift. \`C-a x\` = pulsa Ctrl+a, suelta, y luego x.

${bindingsList}

## Alternativa automática

Si la máquina puede llegar a mi app *toolbox*, existe un instalador que hace todo lo anterior:

\`\`\`bash
curl -fsSL ${ORIGIN_PLACEHOLDER}/tmux/install.sh | bash
\`\`\`
`;
}

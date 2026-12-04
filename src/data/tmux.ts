/**
 * Atajos de tmux extraídos de ~/.tmux.conf (source: "custom")
 * y los defaults de tmux 3.7c que siguen activos (source: "default"),
 * verificados con `tmux list-keys`.
 */

export type CategoryId = "esenciales" | "sesiones" | "ventanas" | "paneles" | "copy" | "popups";

export type Category = {
  id: CategoryId;
  label: string;
  description: string;
  icon: "bolt" | "layers" | "window" | "panes" | "cursor" | "popup";
};

export const categories: Category[] = [
  { id: "esenciales", label: "Esenciales", description: "Prefijo, recarga y toggles", icon: "bolt" },
  { id: "sesiones", label: "Sesiones", description: "Crear, saltar y renombrar", icon: "layers" },
  { id: "ventanas", label: "Ventanas", description: "Pestañas del status bar", icon: "window" },
  { id: "paneles", label: "Paneles", description: "Splits, foco y tamaño", icon: "panes" },
  { id: "copy", label: "Copy mode", description: "Selección estilo vi → pbcopy", icon: "cursor" },
  { id: "popups", label: "Popups", description: "Ventanas flotantes", icon: "popup" },
];

export type Binding = {
  id: string;
  /** Requiere pulsar el prefijo (C-a) antes. */
  prefix: boolean;
  /** Teclas a mostrar (después del prefijo). */
  keys: string[];
  /** Notación tmux del atajo (es lo que "Probar" envía a la Terminal). */
  match: string[];
  /** Tabla de teclas: "copy" = copy-mode-vi. */
  table?: "copy";
  action: string;
  command: string;
  category: CategoryId;
  source: "custom" | "default";
  repeat?: boolean;
};

export const PREFIX = { display: ["⌃", "A"], match: "C-a" };

export const bindings: Binding[] = [
  // ── Esenciales ───────────────────────────────────────────────
  { id: "send-prefix", prefix: true, keys: ["⌃", "A"], match: ["C-a"], action: "Enviar C-a literal a la app (ej. inicio de línea)", command: "send-prefix", category: "esenciales", source: "custom" },
  { id: "reload", prefix: true, keys: ["R"], match: ["r"], action: "Recargar ~/.tmux.conf con animación typewriter", command: "source-file ~/.tmux.conf", category: "esenciales", source: "custom" },
  { id: "mouse", prefix: true, keys: ["M"], match: ["m"], action: "Activar / desactivar el mouse", command: "set -g mouse", category: "esenciales", source: "custom" },
  { id: "sync", prefix: true, keys: ["⇧", "S"], match: ["S"], action: "Sincronizar escritura en todos los panes", command: "setw synchronize-panes", category: "esenciales", source: "custom" },
  { id: "command-prompt", prefix: true, keys: [":"], match: [":"], action: "Abrir prompt de comandos tmux", command: "command-prompt", category: "esenciales", source: "default" },
  { id: "list-keys", prefix: true, keys: ["?"], match: ["?"], action: "Listar todos los atajos", command: "list-keys -N", category: "esenciales", source: "default" },
  { id: "describe-key", prefix: true, keys: ["/"], match: ["/"], action: "Describir qué hace una tecla", command: "describe-key", category: "esenciales", source: "default" },
  { id: "clock", prefix: true, keys: ["T"], match: ["t"], action: "Mostrar reloj grande (mauve)", command: "clock-mode", category: "esenciales", source: "default" },
  { id: "messages", prefix: true, keys: ["~"], match: ["~"], action: "Ver mensajes recientes de tmux", command: "show-messages", category: "esenciales", source: "default" },

  // ── Sesiones ─────────────────────────────────────────────────
  { id: "sessions", prefix: true, keys: ["S"], match: ["s"], action: "Selector de sesiones con fzf (popup)", command: "display-popup … | fzf | switch-client", category: "sesiones", source: "custom" },
  { id: "projects", prefix: true, keys: ["O"], match: ["o"], action: "Saltar a proyecto desde zoxide (crea sesión si no existe)", command: "display-popup … zoxide query -l | fzf", category: "sesiones", source: "custom" },
  { id: "rename-session", prefix: true, keys: ["$"], match: ["$"], action: "Renombrar la sesión actual", command: "rename-session", category: "sesiones", source: "custom" },
  { id: "detach", prefix: true, keys: ["D"], match: ["d"], action: "Desconectarse (la sesión sigue viva)", command: "detach-client", category: "sesiones", source: "default" },
  { id: "prev-client", prefix: true, keys: ["("], match: ["("], action: "Sesión anterior", command: "switch-client -p", category: "sesiones", source: "default" },
  { id: "next-client", prefix: true, keys: [")"], match: [")"], action: "Sesión siguiente", command: "switch-client -n", category: "sesiones", source: "default" },

  // ── Ventanas ─────────────────────────────────────────────────
  { id: "new-window", prefix: true, keys: ["C"], match: ["c"], action: "Nueva ventana en el directorio actual", command: 'new-window -c "#{pane_current_path}"', category: "ventanas", source: "custom" },
  { id: "win-n", prefix: false, keys: ["⌥", "1…5"], match: ["M-1", "M-2", "M-3", "M-4", "M-5"], action: "Ir directo a la ventana 1–5 (sin prefijo)", command: "select-window -t N", category: "ventanas", source: "custom" },
  { id: "next-window", prefix: true, keys: ["N"], match: ["n"], action: "Ventana siguiente", command: "next-window", category: "ventanas", source: "custom", repeat: true },
  { id: "prev-window", prefix: true, keys: ["P"], match: ["p"], action: "Ventana anterior", command: "previous-window", category: "ventanas", source: "custom", repeat: true },
  { id: "last-window", prefix: true, keys: ["⇥"], match: ["Tab"], action: "Alternar con la última ventana", command: "last-window", category: "ventanas", source: "custom" },
  { id: "swap-left", prefix: false, keys: ["⌃", "⇧", "←"], match: ["C-S-Left"], action: "Mover ventana a la izquierda", command: "swap-window -t -1; select-window -t -1", category: "ventanas", source: "custom" },
  { id: "swap-right", prefix: false, keys: ["⌃", "⇧", "→"], match: ["C-S-Right"], action: "Mover ventana a la derecha", command: "swap-window -t +1; select-window -t +1", category: "ventanas", source: "custom" },
  { id: "rename-window", prefix: true, keys: [","], match: [","], action: "Renombrar ventana", command: "rename-window", category: "ventanas", source: "custom" },
  { id: "kill-window", prefix: true, keys: ["&"], match: ["&"], action: "Cerrar ventana actual", command: "kill-window", category: "ventanas", source: "default" },
  { id: "choose-tree", prefix: true, keys: ["W"], match: ["w"], action: "Árbol de sesiones y ventanas", command: "choose-tree -Zw", category: "ventanas", source: "default" },
  { id: "find-window", prefix: true, keys: ["F"], match: ["f"], action: "Buscar texto en panes", command: "find-window", category: "ventanas", source: "default" },

  // ── Paneles ──────────────────────────────────────────────────
  { id: "split-h", prefix: true, keys: ["|"], match: ["|"], action: "Dividir lado a lado", command: 'split-window -h -c "#{pane_current_path}"', category: "paneles", source: "custom" },
  { id: "split-v", prefix: true, keys: ["-"], match: ["-"], action: "Dividir arriba / abajo", command: 'split-window -v -c "#{pane_current_path}"', category: "paneles", source: "custom" },
  { id: "split-h-full", prefix: true, keys: ["\\"], match: ["\\"], action: "Split vertical a altura completa", command: 'split-window -fh -c "#{pane_current_path}"', category: "paneles", source: "custom" },
  { id: "split-v-full", prefix: true, keys: ["_"], match: ["_"], action: "Split horizontal a ancho completo", command: 'split-window -fv -c "#{pane_current_path}"', category: "paneles", source: "custom" },
  { id: "alt-nav", prefix: false, keys: ["⌥", "←↑↓→"], match: ["M-Left", "M-Right", "M-Up", "M-Down"], action: "Moverse entre panes (sin prefijo)", command: "select-pane -L/-R/-U/-D", category: "paneles", source: "custom" },
  { id: "vim-nav", prefix: true, keys: ["H J K L"], match: ["h", "j", "k", "l"], action: "Moverse entre panes estilo vim", command: "select-pane -L/-D/-U/-R", category: "paneles", source: "custom" },
  { id: "resize", prefix: true, keys: ["⇧", "H J K L"], match: ["H", "J", "K", "L"], action: "Redimensionar 5 celdas", command: "resize-pane -L/-D/-U/-R 5", category: "paneles", source: "custom", repeat: true },
  { id: "zoom", prefix: true, keys: ["Z"], match: ["z"], action: "Zoom al pane (toggle)", command: "resize-pane -Z", category: "paneles", source: "custom" },
  { id: "even", prefix: true, keys: ["="], match: ["="], action: "Repartir panes equitativamente", command: "select-layout -E", category: "paneles", source: "custom" },
  { id: "kill-pane", prefix: true, keys: ["X"], match: ["x"], action: "Cerrar pane activo", command: "kill-pane", category: "paneles", source: "default" },
  { id: "last-pane", prefix: true, keys: [";"], match: [";"], action: "Volver al pane anterior", command: "last-pane", category: "paneles", source: "default" },
  { id: "display-panes", prefix: true, keys: ["Q"], match: ["q"], action: "Mostrar números de panes", command: "display-panes", category: "paneles", source: "default" },
  { id: "break-pane", prefix: true, keys: ["!"], match: ["!"], action: "Sacar pane a una ventana nueva", command: "break-pane", category: "paneles", source: "default" },
  { id: "swap-pane", prefix: true, keys: ["{ }"], match: ["{", "}"], action: "Intercambiar pane arriba / abajo", command: "swap-pane -U / -D", category: "paneles", source: "default" },
  { id: "next-layout", prefix: true, keys: ["␣"], match: ["Space"], action: "Rotar entre layouts", command: "next-layout", category: "paneles", source: "default" },
  { id: "preset-layouts", prefix: true, keys: ["⌥", "1…5"], match: ["M-1", "M-2", "M-3", "M-4", "M-5"], action: "Layouts predefinidos (even, main, tiled)", command: "select-layout <preset>", category: "paneles", source: "default" },
  { id: "floating-pane", prefix: true, keys: ["*"], match: ["*"], action: "Nuevo pane flotante (novedad 3.7)", command: "new-pane -f", category: "paneles", source: "default" },

  // ── Copy mode (vi) ───────────────────────────────────────────
  { id: "copy-enter", prefix: true, keys: ["↵"], match: ["Enter"], action: "Entrar a copy mode", command: "copy-mode", category: "copy", source: "custom" },
  { id: "copy-enter-default", prefix: true, keys: ["["], match: ["["], action: "Entrar a copy mode (default)", command: "copy-mode", category: "copy", source: "default" },
  { id: "copy-v", prefix: false, table: "copy", keys: ["V"], match: ["v"], action: "Iniciar selección", command: "send -X begin-selection", category: "copy", source: "custom" },
  { id: "copy-cv", prefix: false, table: "copy", keys: ["⌃", "V"], match: ["C-v"], action: "Selección rectangular", command: "send -X rectangle-toggle", category: "copy", source: "custom" },
  { id: "copy-y", prefix: false, table: "copy", keys: ["Y"], match: ["y"], action: "Copiar al portapapeles de macOS y salir", command: 'send -X copy-pipe-and-cancel "pbcopy"', category: "copy", source: "custom" },
  { id: "copy-esc", prefix: false, table: "copy", keys: ["esc"], match: ["Escape"], action: "Salir de copy mode", command: "send -X cancel", category: "copy", source: "custom" },
  { id: "copy-search", prefix: false, table: "copy", keys: ["/ ?"], match: ["/", "?"], action: "Buscar hacia adelante / atrás", command: "search-forward / search-backward", category: "copy", source: "default" },
  { id: "copy-next", prefix: false, table: "copy", keys: ["n N"], match: ["n", "N"], action: "Siguiente / anterior coincidencia", command: "search-again / search-reverse", category: "copy", source: "default" },
  { id: "copy-top", prefix: false, table: "copy", keys: ["g G"], match: ["g", "G"], action: "Ir al inicio / final del historial", command: "history-top / history-bottom", category: "copy", source: "default" },
  { id: "copy-page", prefix: false, table: "copy", keys: ["⌃", "U D"], match: ["C-u", "C-d"], action: "Media página arriba / abajo", command: "halfpage-up / halfpage-down", category: "copy", source: "default" },
  { id: "paste", prefix: true, keys: ["]"], match: ["]"], action: "Pegar el último buffer", command: "paste-buffer", category: "copy", source: "default" },

  // ── Popups ───────────────────────────────────────────────────
  { id: "scratch", prefix: false, keys: ["⌥", "G"], match: ["M-g"], action: "Terminal scratch flotante (abre / cierra)", command: "display-popup … tmux new -A -s scratch", category: "popups", source: "custom" },
  { id: "lazygit", prefix: true, keys: ["G"], match: ["g"], action: "lazygit en popup 90%", command: 'display-popup -E -w 90% -h 90% "lazygit"', category: "popups", source: "custom" },
  { id: "btop", prefix: true, keys: ["B"], match: ["b"], action: "btop en popup 90%", command: 'display-popup -E -w 90% -h 90% "btop"', category: "popups", source: "custom" },
];

/** Atajos con varias teclas: efecto por (binding, tecla). */
export type CliCommand = {
  command: string;
  description: string;
  group: "Sesiones" | "Config" | "Utilidades";
};

export const cliCommands: CliCommand[] = [
  { group: "Sesiones", command: "tmux new -s trabajo", description: "Crear sesión con nombre" },
  { group: "Sesiones", command: "tmux new -A -s trabajo", description: "Adjuntar si existe, si no crearla" },
  { group: "Sesiones", command: "tmux a -t trabajo", description: "Adjuntarse a una sesión" },
  { group: "Sesiones", command: "tmux ls", description: "Listar sesiones" },
  { group: "Sesiones", command: "tmux kill-session -t trabajo", description: "Matar una sesión" },
  { group: "Sesiones", command: "tmux kill-server", description: "Matar todas las sesiones" },
  { group: "Config", command: "tmux source-file ~/.tmux.conf", description: "Recargar config desde la shell" },
  { group: "Config", command: "tmux list-keys -N", description: "Atajos con descripción" },
  { group: "Config", command: "tmux list-keys -T copy-mode-vi", description: "Atajos del copy mode" },
  { group: "Config", command: "tmux show -g | less", description: "Ver opciones globales" },
  { group: "Utilidades", command: "tmux capture-pane -pS -3000 > pane.txt", description: "Volcar historial del pane a archivo" },
  { group: "Utilidades", command: "tmux display-popup -E -w 80% -h 80% btop", description: "Lanzar cualquier cosa en popup" },
  { group: "Utilidades", command: "tmux setw synchronize-panes on", description: "Escribir en todos los panes a la vez" },
  { group: "Utilidades", command: 'tmux new-window -n logs "tail -f app.log"', description: "Ventana con nombre ejecutando un comando" },
];

export const tmuxMeta = {
  version: "3.7c",
  prefix: "C-a",
  theme: "Catppuccin Mocha",
  configPath: "~/.tmux.conf",
  historyLimit: "50 000",
  repeatTime: 600,
};

/** Atajos propios en notación tmux (para el prompt de agentes). */
export function agentBindings(): { keys: string; action: string }[] {
  return bindings
    .filter((b) => b.source === "custom" && !b.table && b.match.length > 0)
    .map((b) => ({ keys: b.match.map((m) => (b.prefix ? `C-a ${m}` : m)).join("`, `"), action: b.action }));
}

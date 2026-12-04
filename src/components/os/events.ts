/** Eventos globales del escritorio (desacoplan apps del gestor de ventanas). */
export const OPEN_APP_EVENT = "os:open-app";
export const NOTIFY_EVENT = "os:notify";
/** Envía una secuencia de teclas (notación tmux) al Linux de la Terminal. */
export const KEYS_EVENT = "os:terminal-keys";
/** Enfoca un atajo concreto en la app de Atajos. */
export const FOCUS_BINDING_EVENT = "os:focus-binding";

export function openApp(id: string) {
  window.dispatchEvent(new CustomEvent(OPEN_APP_EVENT, { detail: id }));
}

export function notify(text: string) {
  window.dispatchEvent(new CustomEvent(NOTIFY_EVENT, { detail: text }));
}


/**
 * "Probar" un atajo: abre la Terminal y le envía las teclas de verdad.
 * Si la Terminal aún no estaba abierta (o el Linux no terminó de cargar), la secuencia
 * queda pendiente y se envía en cuanto la máquina esté lista.
 */
let pendingKeys: string[] | null = null;
export function sendKeysToTerminal(seq: string[]) {
  pendingKeys = seq;
  openApp("terminal");
  window.dispatchEvent(new CustomEvent(KEYS_EVENT));
}
export function takePendingKeys(): string[] | null {
  const seq = pendingKeys;
  pendingKeys = null;
  return seq;
}


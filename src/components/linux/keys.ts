/**
 * Traduce una tecla en notación tmux ("C-a", "M-g", "C-S-Left", "Enter", "|"…)
 * a los bytes que enviaría un terminal xterm real.
 */
const ARROWS: Record<string, string> = { Up: "A", Down: "B", Right: "C", Left: "D" };
const NAMED: Record<string, string> = { Enter: "\r", Space: " ", Tab: "\t", Escape: "\x1b", BSpace: "\x7f" };

export function tmuxKeyToBytes(key: string): string {
  if (key.length === 1) return key;
  if (NAMED[key]) return NAMED[key];

  const parts = key.split("-");
  const base = parts.pop()!;
  const mods = new Set(parts);
  const ctrl = mods.has("C");
  const meta = mods.has("M");
  const shift = mods.has("S");

  if (ARROWS[base]) {
    // Modificador xterm: 1 + (shift 1) + (alt 2) + (ctrl 4)
    const m = 1 + (shift ? 1 : 0) + (meta ? 2 : 0) + (ctrl ? 4 : 0);
    return m === 1 ? `\x1b[${ARROWS[base]}` : `\x1b[1;${m}${ARROWS[base]}`;
  }

  let out = NAMED[base] ?? base;
  if (ctrl && out.length === 1) out = String.fromCharCode(out.toLowerCase().charCodeAt(0) & 0x1f);
  if (meta) out = `\x1b${out}`;
  return out;
}

/** Texto legible de una secuencia, p. ej. "C-a |". */
export const describeKeys = (seq: string[]) => seq.join(" ");

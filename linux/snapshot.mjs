// Arranca el Alpine en v86 (Node), espera a que tmux esté abierto y guarda el estado de la máquina.
// En el navegador se restaura ese estado: la terminal aparece en 1-2 s en vez de arrancar de cero.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { V86 } from "v86";

const variant = "terminal";
const here = import.meta.dirname;
const cfg = JSON.parse(fs.readFileSync(path.join(here, "vm-config.json"), "utf8"));

const root = path.resolve(here, "..");
const pub = (p) => path.join(root, "public", p);
const raw = path.join(here, ".cache", `state-${variant}.bin`);
const out = pub(`${cfg.out}/state.bin.zst`);

const emulator = new V86({
  wasm_path: path.join(root, "node_modules/v86/build/v86.wasm"),
  memory_size: cfg.memoryMB * 1024 * 1024,
  vga_memory_size: cfg.vgaMemoryMB * 1024 * 1024,
  bios: { url: pub("v86/seabios.bin") },
  vga_bios: { url: pub("v86/vgabios.bin") },
  filesystem: { baseurl: pub(`${cfg.out}/flat/`), basefs: pub(`${cfg.out}/fs.json`) },
  bzimage_initrd_from_filesystem: true,
  cmdline: cfg.cmdline,
  uart1: true,
  autostart: true,
  disable_keyboard: true,
  disable_mouse: true,
  disable_speaker: true,
});

const started = Date.now();
const secs = () => ((Date.now() - started) / 1000).toFixed(1);
let tty = "";
let agent = "";
const state = { tmux: false, agent: false };
emulator.add_listener("serial0-output-byte", (b) => {
  tty += String.fromCharCode(b);
  if (!state.tmux && tty.includes("\x1b[?1049h")) {
    state.tmux = true;
    console.log(`  tmux abierto (${secs()} s)`);
  }
});
emulator.add_listener("serial1-output-byte", (b) => {
  agent += String.fromCharCode(b);
  if (!state.agent && agent.includes("ready")) {
    state.agent = true;
    console.log(`  agente listo (${secs()} s)`);
  }
});

const isReady = () => state.agent && state.tmux;

console.log(`Arrancando ${variant} en v86…`);
const deadline = Date.now() + 15 * 60 * 1000;
while (!isReady()) {
  if (Date.now() > deadline) {
    console.error("Tiempo agotado. Última salida de la consola:\n" + tty.slice(-6000));
    process.exit(1);
  }
  await new Promise((r) => setTimeout(r, 500));
}
// Deja que todo termine de dibujarse y la máquina quede en reposo
await new Promise((r) => setTimeout(r, 4000));
await emulator.stop();
const buf = await emulator.save_state();
fs.writeFileSync(raw, Buffer.from(buf));
execFileSync("zstd", ["-q", "-f", "-19", "-T0", raw, "-o", out]);
console.log(`Snapshot: ${(buf.byteLength / 1048576).toFixed(0)} MB → ${(fs.statSync(out).size / 1048576).toFixed(1)} MB (zstd)`);
await emulator.destroy();
process.exit(0);

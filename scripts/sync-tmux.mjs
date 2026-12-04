#!/usr/bin/env node
// Copia tu configuración de tmux actual al repo (dotfiles/tmux) para que la app
// la muestre y genere el instalador. Uso: npm run tmux:sync
import { copyFileSync, mkdirSync, readdirSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const home = homedir();
const dest = join(process.cwd(), "dotfiles", "tmux");
mkdirSync(join(dest, "scripts"), { recursive: true });

const conf = join(home, ".tmux.conf");
if (!existsSync(conf)) {
  console.error("No se encontró ~/.tmux.conf");
  process.exit(1);
}
copyFileSync(conf, join(dest, "tmux.conf"));
console.log("✓ ~/.tmux.conf");

const scriptsDir = join(home, ".tmux", "scripts");
if (existsSync(scriptsDir)) {
  for (const f of readdirSync(scriptsDir)) {
    copyFileSync(join(scriptsDir, f), join(dest, "scripts", f));
    console.log(`✓ ~/.tmux/scripts/${f}`);
  }
}
console.log(`\nCopiado en ${dest}`);

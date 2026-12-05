"use client";

import { memo, type ReactNode } from "react";
import { CriptoApp } from "@/components/apps/cripto-app";
import { ErApp } from "@/components/er/er-app";
import { MicroApp } from "@/components/micro/micro-app";
import { ReplicarApp } from "@/components/apps/replicar-app";
import { SettingsApp } from "@/components/apps/settings-app";
import { TablerosApp } from "@/components/apps/tableros-app";
import { ShortcutsApp } from "@/components/apps/shortcuts-app";
import { TerminalApp } from "@/components/apps/terminal-app";
import { TunelApp } from "@/components/apps/tunel-app";
import { WelcomeApp } from "@/components/apps/welcome-app";
import type { IconName } from "@/components/ui/icons";
import type { OsData } from "./types";

/**
 * Registro de aplicaciones del escritorio.
 * Para agregar una tool nueva: crea su componente en src/components/apps y añádela aquí.
 * Dock, lanzador y búsqueda se alimentan de esta lista.
 */
export type AppDef = {
  id: string;
  name: string;
  description: string;
  icon: IconName;
  /** Color de la app (tiñe su ícono). */
  color: string;
  size: { w: number; h: number };
  pinned: boolean;
  keywords: string;
  render: (data: OsData) => ReactNode;
};

export const APPS: AppDef[] = [
  {
    id: "terminal",
    name: "Terminal",
    description: "Alpine Linux real en el navegador (WebAssembly) con tu tmux",
    icon: "terminal",
    color: "#10b981",
    size: { w: 860, h: 540 },
    pinned: true,
    keywords: "tmux shell consola linux alpine bash v86 wasm",
    render: () => <TerminalApp />,
  },
  {
    id: "atajos",
    name: "Atajos de tmux",
    description: "Explora los atajos de tu config y los comandos de shell",
    icon: "keyboard",
    color: "#8b5cf6",
    size: { w: 920, h: 620 },
    pinned: true,
    keywords: "tmux atajos keybindings teclas comandos shell cheatsheet",
    render: () => <ShortcutsApp />,
  },
  {
    id: "replicar",
    name: "Replicar tmux",
    description: "Lleva tu config a otra máquina: instalador, prompt para agentes y archivos",
    icon: "package",
    color: "#f97316",
    size: { w: 940, h: 640 },
    pinned: true,
    keywords: "tmux instalar install dotfiles agente prompt markdown copiar otra maquina",
    render: (d) => <ReplicarApp data={d} />,
  },
  {
    id: "tableros",
    name: "Tableros",
    description: "Tus dashboards embebidos (Power BI, Looker Studio, Grafana…)",
    icon: "chart",
    color: "#0ea5e9",
    size: { w: 1120, h: 720 },
    pinned: true,
    keywords: "tableros dashboards bi powerbi looker grafana metabase reportes iframe embebido",
    render: () => <TablerosApp />,
  },
  {
    id: "cripto",
    name: "Cripto",
    description: "Pares de llaves (SSH, RSA, ECDSA, Ed25519), cifrado AES, hashes y secretos",
    icon: "lock",
    color: "#f59e0b",
    size: { w: 880, h: 700 },
    pinned: true,
    keywords: "cripto encriptar cifrar descifrar llaves claves ssh rsa ecdsa ed25519 x25519 pem jwk aes hash sha hmac contraseña password token uuid secreto",
    render: () => <CriptoApp />,
  },
  {
    id: "diagrama",
    name: "Diagrama ER",
    description: "Pega CREATE TABLE y dibuja tablas y relaciones; edítalas y exporta SQL, DBML, Mermaid o PNG",
    icon: "diagram",
    color: "#6366f1",
    size: { w: 1280, h: 800 },
    pinned: true,
    keywords: "diagrama er erd entidad relacion base de datos bd sql create table schema esquema tablas llaves foraneas fk pk postgres mysql sqlite sql server dbml mermaid modelo datos",
    render: () => <ErApp />,
  },
  {
    id: "microservicios",
    name: "Microservicios",
    description: "Aprende arquitectura de microservicios con escenas animadas e interactivas, y diseña la tuya",
    icon: "nodes",
    color: "#14b8a6",
    size: { w: 1280, h: 820 },
    pinned: true,
    keywords: "microservicios microservices arquitectura monolito api gateway kafka eventos mensajeria saga circuit breaker kubernetes docker contenedores escalado observabilidad trazas ddd dominio diseño sistemas distribuidos rest grpc",
    render: () => <MicroApp />,
  },
  {
    id: "tunel",
    name: "Túnel temporal",
    description: "Cloudflare Quick Tunnel: publica tu localhost en una URL temporal, paso a paso",
    icon: "cloud",
    color: "#f38020",
    size: { w: 1000, h: 700 },
    pinned: true,
    keywords: "cloudflare cloudflared tunnel tunel trycloudflare quick temporal localhost exponer publicar compartir url webhook puerto",
    render: () => <TunelApp />,
  },
  {
    id: "configuracion",
    name: "Configuración",
    description: "Tema, color de acento, fondo de escritorio e información del sistema",
    icon: "gear",
    color: "#64748b",
    size: { w: 780, h: 560 },
    pinned: true,
    keywords: "ajustes settings tema oscuro claro acento fondo wallpaper acerca",
    render: (d) => <SettingsApp data={d} />,
  },
  {
    id: "bienvenida",
    name: "Bienvenida",
    description: "Primeros pasos en toolbox OS",
    icon: "sparkle",
    color: "#ec4899",
    size: { w: 660, h: 600 },
    pinned: false,
    keywords: "ayuda inicio tour help",
    render: () => <WelcomeApp />,
  },
];

export const APP_MAP: Record<string, AppDef> = Object.fromEntries(APPS.map((a) => [a.id, a]));

/** Contenido de la ventana, memoizado: no se re-renderiza al mover/enfocar ventanas. */
export const AppBody = memo(function AppBody({ id, data }: { id: string; data: OsData }) {
  return <>{APP_MAP[id]?.render(data)}</>;
});

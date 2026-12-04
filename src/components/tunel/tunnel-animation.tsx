"use client";

import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/ui/icons";

/**
 * Animación paso a paso de un Quick Tunnel de Cloudflare:
 * cloudflared abre una conexión SALIENTE hacia Cloudflare y las visitas
 * vuelven por esa misma conexión, sin abrir puertos en tu red.
 */

const URL_DEMO = "https://dulce-rio-ejemplo.trycloudflare.com";
const STEP_MS = 3400;

type Pt = { x: number; y: number };
const NODE = { w: 136, h: 60 };
const P = {
  visitor: { x: 96, y: 222 },
  edge: { x: 290, y: 100 },
  cf: { x: 590, y: 100 },
  app: { x: 676, y: 236 },
} satisfies Record<string, Pt>;
const WALL_X = 455;

const line = (...pts: Pt[]) => pts.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.y}`).join(" ");

type Packet = { path: string; tone: "conn" | "req" | "res"; dur: number; count?: number };
type Step = {
  title: string;
  text: string;
  active: (keyof typeof P)[];
  packets: Packet[];
  log: string[];
};

const STEPS: Step[] = [
  {
    title: "Arrancas cloudflared",
    text: "Tu app ya corre en localhost:8080. Ejecutas cloudflared apuntando a ella. No necesitas cuenta, dominio ni abrir puertos.",
    active: ["cf", "app"],
    packets: [],
    log: ["$ cloudflared tunnel --url http://localhost:8080", "INF Requesting new quick Tunnel on trycloudflare.com..."],
  },
  {
    title: "Abre una conexión saliente",
    text: "cloudflared llama hacia afuera, a la red de Cloudflare, por el puerto 7844 (QUIC por UDP, o HTTP/2 por TCP). Tu firewall solo ve tráfico saliente: nada entra sin que tu máquina lo haya pedido.",
    active: ["cf", "edge"],
    packets: [{ path: line(P.cf, P.edge), tone: "conn", dur: 1.3, count: 3 }],
    log: ["INF Registered tunnel connection connIndex=0 … protocol=quic"],
  },
  {
    title: "Cloudflare te da una URL pública",
    text: "Cloudflare asigna un subdominio aleatorio en trycloudflare.com y lo asocia a tu túnel. La URL cambia cada vez que lo vuelves a abrir.",
    active: ["edge"],
    packets: [],
    log: ["INF Your quick Tunnel has been created! Visit it at:", `INF ${URL_DEMO}`],
  },
  {
    title: "Alguien abre la URL",
    text: "El visitante entra a la URL desde cualquier red. La petición HTTPS llega primero a Cloudflare, nunca directo a tu máquina.",
    active: ["visitor", "edge"],
    packets: [{ path: line(P.visitor, P.edge), tone: "req", dur: 1.4, count: 2 }],
    log: [],
  },
  {
    title: "Viaja por el túnel",
    text: "Cloudflare reenvía la petición por la conexión que cloudflared ya tenía abierta. Por eso cruza el firewall sin abrir puertos de entrada.",
    active: ["edge", "cf"],
    packets: [{ path: line(P.edge, P.cf), tone: "req", dur: 1.5, count: 2 }],
    log: [],
  },
  {
    title: "cloudflared la pasa a tu app",
    text: "cloudflared actúa como proxy local: hace la petición a http://localhost:8080 como si fuera un navegador más en tu máquina.",
    active: ["cf", "app"],
    packets: [{ path: line(P.cf, P.app), tone: "req", dur: 1.1, count: 2 }],
    log: ["[tu app] GET / 200 · 12 ms"],
  },
  {
    title: "La respuesta vuelve igual",
    text: "La respuesta hace el camino inverso: app → cloudflared → túnel → Cloudflare → visitante. Para el visitante es una web HTTPS normal.",
    active: ["app", "cf", "edge", "visitor"],
    packets: [{ path: line(P.app, P.cf, P.edge, P.visitor), tone: "res", dur: 2.4, count: 3 }],
    log: [],
  },
  {
    title: "Ctrl+C y se acabó",
    text: "Al detener cloudflared la conexión se cierra y la URL deja de funcionar. La próxima vez tendrás otra URL distinta.",
    active: ["cf"],
    packets: [],
    log: ["^C", "INF Initiated graceful shutdown"],
  },
];

const TONE = {
  conn: "fill-[#f38020]",
  req: "fill-accent",
  res: "fill-ctp-green",
};

function usePrefersReducedMotion() {
  const [reduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  return reduced;
}

export function TunnelAnimation() {
  const reduced = usePrefersReducedMotion();
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(!reduced);
  const s = STEPS[step];

  useEffect(() => {
    if (!playing) return;
    const t = window.setTimeout(() => setStep((i) => (i + 1) % STEPS.length), STEP_MS);
    return () => window.clearTimeout(t);
  }, [playing, step]);

  const go = (i: number) => {
    setPlaying(false);
    setStep((i + STEPS.length) % STEPS.length);
  };

  const tunnelOpen = step >= 1 && step <= 6;
  const urlShown = step >= 2;
  const closed = step === 7;
  const log = STEPS.slice(0, step + 1).flatMap((x) => x.log);

  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--win-line)] bg-ctp-base">
      <div>
        {/* Diagrama */}
        <div className="border-b border-[var(--win-line)] p-3">
          <svg viewBox="0 0 780 300" className="h-auto w-full" role="img" aria-label={`Paso ${step + 1}: ${s.title}`}>
            {/* Zonas */}
            <rect x="8" y="8" width={WALL_X - 18} height="284" rx="16" className="fill-fg/[0.025]" />
            <rect x={WALL_X + 10} y="8" width={780 - WALL_X - 18} height="284" rx="16" className="fill-accent/[0.05]" />
            <text x="24" y="32" className="fill-ctp-overlay1 text-[11px] font-semibold tracking-[0.12em]">
              INTERNET
            </text>
            <text x={WALL_X + 26} y="32" className="fill-ctp-overlay1 text-[11px] font-semibold tracking-[0.12em]">
              TU RED PRIVADA
            </text>

            {/* Firewall / NAT */}
            <line x1={WALL_X} y1="14" x2={WALL_X} y2="286" strokeWidth="3" strokeDasharray="6 6" className="stroke-ctp-red/60" />
            <rect x={WALL_X - 44} y="262" width="88" height="20" rx="10" className="fill-ctp-base" />
            <text x={WALL_X} y="276" textAnchor="middle" className="fill-ctp-red text-[10px] font-semibold">
              firewall / NAT
            </text>

            {/* Conexión entrante bloqueada (solo al abrir el túnel) */}
            {step === 1 && (
              <g className="animate-fade">
                <line x1={WALL_X - 110} y1="196" x2={WALL_X - 14} y2="196" strokeWidth="2" strokeDasharray="4 4" className="stroke-ctp-red" />
                <path d={`M${WALL_X - 20} 190 l8 6 -8 6`} fill="none" strokeWidth="2" className="stroke-ctp-red" />
                <g transform={`translate(${WALL_X} 196)`}>
                  <circle r="11" className="fill-ctp-red" />
                  <path d="M-4 -4 L4 4 M4 -4 L-4 4" strokeWidth="2.4" strokeLinecap="round" className="stroke-white" />
                </g>
                <text x={WALL_X - 62} y="220" textAnchor="middle" className="fill-ctp-red text-[10.5px] font-medium">
                  entrante: cerrado
                </text>
                <text x={WALL_X - 62} y="234" textAnchor="middle" className="fill-ctp-overlay1 text-[10px]">
                  (no abres puertos)
                </text>
              </g>
            )}

            {/* Enlaces */}
            <path d={line(P.visitor, P.edge)} fill="none" strokeWidth="2" strokeDasharray="3 5" className="stroke-fg/20" />
            <path d={line(P.cf, P.app)} fill="none" strokeWidth="2" strokeDasharray="3 5" className="stroke-fg/20" />

            {/* El túnel */}
            <g style={{ opacity: tunnelOpen ? 1 : closed ? 0.25 : 0.12, transition: "opacity 400ms" }}>
              <rect x={P.edge.x} y={P.edge.y - 11} width={P.cf.x - P.edge.x} height="22" rx="11" className="fill-[#f38020]/15 stroke-[#f38020]/60" strokeWidth="1.5" />
              {tunnelOpen && (
                <line x1={P.edge.x} y1={P.edge.y} x2={P.cf.x} y2={P.cf.y} strokeWidth="2" strokeDasharray="8 8" className="stroke-[#f38020]">
                  <animate attributeName="stroke-dashoffset" from="0" to="32" dur="1s" repeatCount="indefinite" />
                </line>
              )}
              <rect x={WALL_X - 78} y={P.edge.y - 60} width="156" height="22" rx="11" className="fill-ctp-base stroke-[#f38020]/50" strokeWidth="1" />
              <text x={WALL_X} y={P.edge.y - 45} textAnchor="middle" className="fill-[#f38020] text-[10.5px] font-semibold">
                túnel saliente · :7844
              </text>
            </g>

            {/* Paquetes */}
            {s.packets.map((pk, i) =>
              Array.from({ length: pk.count ?? 1 }, (_, j) => (
                <circle key={`${step}-${i}-${j}`} r="6.5" className={`${TONE[pk.tone]} stroke-ctp-base`} strokeWidth="2" opacity="0">
                  <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.1;0.85;1" dur={`${pk.dur}s`} begin="indefinite" repeatCount="indefinite" ref={start(j * (pk.dur / (pk.count ?? 1)))} />
                  <animateMotion path={pk.path} dur={`${pk.dur}s`} begin="indefinite" repeatCount="indefinite" ref={start(j * (pk.dur / (pk.count ?? 1)))} />
                </circle>
              )),
            )}

            {/* Nodos */}
            <Node at={P.visitor} icon="user" title="Visitante" sub="cualquier red" active={s.active.includes("visitor")} />
            <Node at={P.edge} icon="cloud" title="Cloudflare" sub="red global" active={s.active.includes("edge")} tint="#f38020" />
            <Node at={P.cf} icon="terminal" title="cloudflared" sub="en tu máquina" active={s.active.includes("cf")} dim={closed} />
            <Node at={P.app} icon="window" title="Tu app" sub="localhost:8080" active={s.active.includes("app")} />

            {/* URL pública */}
            {urlShown && (
              <g key={closed ? "closed" : "open"} className="animate-fade">
                <rect x={P.edge.x - 128} y={P.edge.y + 40} width="256" height="26" rx="13" className={closed ? "fill-fg/[0.05]" : "fill-[#f38020]/15"} />
                <text
                  x={P.edge.x}
                  y={P.edge.y + 57}
                  textAnchor="middle"
                  className={`font-mono text-[11px] ${closed ? "fill-ctp-overlay0 line-through" : "fill-ctp-text"}`}
                  textDecoration={closed ? "line-through" : undefined}
                >
                  {URL_DEMO.replace("https://", "")}
                </text>
              </g>
            )}
          </svg>

          {/* Leyenda */}
          <div className="mt-1 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11.5px] text-ctp-overlay1">
            <Legend className="bg-[#f38020]" label="conexión de cloudflared" />
            <Legend className="bg-accent" label="petición" />
            <Legend className="bg-ctp-green" label="respuesta" />
          </div>
        </div>

        {/* Explicación + log */}
        <div className="grid @2xl:grid-cols-2">
        <div className="flex flex-col border-b border-[var(--win-line)] @2xl:border-r @2xl:border-b-0">
          <div className="flex-1 p-4">
            <p className="text-[11px] font-semibold tracking-wide text-accent uppercase">
              Paso {step + 1} de {STEPS.length}
            </p>
            <h3 key={`t-${step}`} className="mt-1 animate-fade text-[15px] font-semibold tracking-tight">
              {s.title}
            </h3>
            <p key={`p-${step}`} className="mt-1.5 animate-fade text-[13px] leading-relaxed text-ctp-subtext1">
              {s.text}
            </p>
          </div>

          <div className="flex items-center gap-1 border-t border-[var(--win-line)] px-3 py-2">
            <CtrlButton label="Paso anterior" onClick={() => go(step - 1)}>
              <Icon name="back" className="size-4" />
            </CtrlButton>
            <CtrlButton label={playing ? "Pausar" : "Reproducir"} onClick={() => setPlaying((p) => !p)} primary>
              {playing ? (
                <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
                  <rect x="6" y="5" width="4" height="14" rx="1" />
                  <rect x="14" y="5" width="4" height="14" rx="1" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
                  <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
                </svg>
              )}
            </CtrlButton>
            <CtrlButton label="Paso siguiente" onClick={() => go(step + 1)}>
              <Icon name="chevron" className="size-4" />
            </CtrlButton>
            <div className="ml-auto flex gap-1" role="tablist" aria-label="Pasos">
              {STEPS.map((x, i) => (
                <button
                  key={x.title}
                  type="button"
                  role="tab"
                  aria-selected={i === step}
                  aria-label={`Paso ${i + 1}: ${x.title}`}
                  onClick={() => go(i)}
                  className={`h-1.5 rounded-full transition-all duration-300 ${i === step ? "w-4 bg-accent" : "w-1.5 bg-fg/20 hover:bg-fg/40"}`}
                />
              ))}
            </div>
          </div>

        </div>

          {/* Terminal simulada */}
          <div className="h-48 overflow-hidden bg-[#1e1e2e] px-3.5 py-3 font-mono text-[11px] leading-[1.65] text-[#cdd6f4] @2xl:h-auto @2xl:min-h-48">
            <div className="flex h-full flex-col justify-end">
              {log.map((l, i) => (
                <p key={`${i}-${l}`} className={`truncate ${i >= log.length - s.log.length ? "animate-fade" : ""} ${logColor(l)}`}>
                  {l}
                </p>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Arranca una animación SMIL al montarse (con begin="indefinite" empezaría en el tiempo del documento). */
function start(offset: number) {
  return (el: SVGAnimationElement | null) => {
    el?.beginElementAt(offset);
  };
}

function logColor(l: string) {
  if (l.startsWith("$")) return "text-[#a6e3a1]";
  if (l.includes("trycloudflare.com") && l.startsWith("INF https")) return "text-[#fab387] font-semibold";
  if (l.startsWith("[tu app]")) return "text-[#89b4fa]";
  if (l === "^C") return "text-[#f38ba8]";
  return "text-[#9399b2]";
}

function Node({ at, icon, title, sub, active, dim, tint }: { at: Pt; icon: IconName; title: string; sub: string; active: boolean; dim?: boolean; tint?: string }) {
  const x = at.x - NODE.w / 2;
  const y = at.y - NODE.h / 2;
  return (
    <g style={{ opacity: dim ? 0.45 : 1, transition: "opacity 300ms" }}>
      <rect
        x={x}
        y={y}
        width={NODE.w}
        height={NODE.h}
        rx="14"
        strokeWidth={active ? 2 : 1}
        className={`fill-ctp-base transition-[stroke] duration-300 ${active ? "stroke-accent" : "stroke-fg/15"}`}
      />
      <g style={{ color: tint ?? "var(--os-accent)" }}>
        <rect x={x + 10} y={at.y - 16} width="32" height="32" rx="9" fill="currentColor" opacity="0.14" />
        <Icon name={icon} x={x + 16} y={at.y - 10} width={20} height={20} className="" style={{ color: tint ?? "var(--os-accent)" }} />
      </g>
      <text x={x + 52} y={at.y - 2} className="fill-ctp-text text-[13px] font-semibold">
        {title}
      </text>
      <text x={x + 52} y={at.y + 14} className="fill-ctp-overlay1 text-[10.5px]">
        {sub}
      </text>
    </g>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`size-2.5 rounded-full ${className}`} />
      {label}
    </span>
  );
}

function CtrlButton({ label, onClick, primary, children }: { label: string; onClick: () => void; primary?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`grid size-8 place-items-center rounded-full transition ${primary ? "bg-accent text-white hover:brightness-110" : "text-ctp-overlay1 hover:bg-fg/[0.07] hover:text-ctp-text"}`}
    >
      {children}
    </button>
  );
}

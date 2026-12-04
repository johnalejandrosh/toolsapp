"use client";

import { useState, type ReactNode } from "react";
import { TunnelAnimation } from "@/components/tunel/tunnel-animation";
import { CopyButton } from "@/components/ui/copy-button";
import { Icon, type IconName } from "@/components/ui/icons";
import { AppTabs } from "./app-ui";

/**
 * Túnel temporal: guía de Cloudflare Quick Tunnels (trycloudflare.com).
 * Fuente: developers.cloudflare.com (Quick Tunnels, Downloads, Tunnel with firewall).
 */
type Tab = "como" | "instalar" | "pasos" | "comandos";

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: "como", label: "Cómo funciona", icon: "sparkle" },
  { id: "instalar", label: "Instalar", icon: "download" },
  { id: "pasos", label: "Paso a paso", icon: "book" },
  { id: "comandos", label: "Comandos", icon: "terminal" },
];

const GH = "https://github.com/cloudflare/cloudflared/releases/latest/download";

export function TunelApp() {
  const [tab, setTab] = useState<Tab>("como");
  return (
    <div>
      <AppTabs tabs={TABS} value={tab} onChange={setTab} />
      <div key={tab} className="mx-auto max-w-4xl animate-fade px-5 py-6 @md:px-7">
        {tab === "como" && <Como onNext={() => setTab("instalar")} />}
        {tab === "instalar" && <Instalar onNext={() => setTab("pasos")} />}
        {tab === "pasos" && <Pasos />}
        {tab === "comandos" && <Comandos />}
      </div>
    </div>
  );
}

// ── Bloques ────────────────────────────────────────────────────────────
const H = ({ children }: { children: ReactNode }) => <h2 className="mb-1 text-[17px] font-semibold tracking-tight">{children}</h2>;
const Lead = ({ children }: { children: ReactNode }) => <p className="mb-5 text-[13.5px] leading-relaxed text-ctp-subtext1">{children}</p>;
const C = ({ children }: { children: ReactNode }) => <code className="rounded-md bg-fg/[0.06] px-1.5 py-0.5 font-mono text-[12px] text-ctp-text">{children}</code>;

/** Bloque de comandos: las líneas que empiezan por # son comentarios y no se copian. */
function Cmd({ lines, title }: { lines: string[]; title?: string }) {
  const copy = lines.filter((l) => !l.startsWith("#")).join("\n");
  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[var(--win-line)] bg-[#1e1e2e]">
      <div className="flex items-center justify-between border-b border-white/[0.06] py-1 pr-1 pl-3">
        <span className="text-[11px] text-[#9399b2]">{title ?? "terminal"}</span>
        <CopyButton text={copy} className="!text-[#9399b2] hover:!bg-white/10 hover:!text-white" />
      </div>
      <pre className="overflow-x-auto px-3.5 py-2.5 font-mono text-[12.5px] leading-relaxed text-[#cdd6f4]">
        {lines.map((l, i) => (
          <div key={i} className={l.startsWith("#") ? "text-[#7f849c]" : ""}>
            {!l.startsWith("#") && l !== "" && <span className="text-[#a6e3a1] select-none">$ </span>}
            {l}
          </div>
        ))}
      </pre>
    </div>
  );
}

function Callout({ tone = "tip", title, children }: { tone?: "tip" | "warn"; title: string; children: ReactNode }) {
  const warn = tone === "warn";
  return (
    <div className={`my-4 rounded-2xl px-4 py-3 ${warn ? "bg-[#e5484d]/[0.07]" : "bg-accent/[0.07]"}`}>
      <p className={`mb-1 flex items-center gap-2 text-[12.5px] font-semibold ${warn ? "text-[#e5484d]" : "text-accent"}`}>
        <Icon name={warn ? "info" : "sparkle"} className="size-4" />
        {title}
      </p>
      <div className="text-[13px] leading-relaxed text-ctp-subtext1">{children}</div>
    </div>
  );
}

function NextButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div className="mt-6 flex justify-end">
      <button type="button" onClick={onClick} className="inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-[13px] font-medium text-white transition hover:brightness-110 active:scale-95">
        {label}
        <Icon name="chevron" className="size-4" />
      </button>
    </div>
  );
}

// ── Cómo funciona ──────────────────────────────────────────────────────
const FACTS: { icon: IconName; title: string; text: ReactNode }[] = [
  { icon: "lock", title: "Sin cuenta ni dominio", text: "No necesitas cuenta de Cloudflare: instalas cloudflared y lo ejecutas." },
  { icon: "wifi", title: "Sin abrir puertos", text: <>Solo conexiones salientes al puerto <C>7844</C> (UDP para QUIC, TCP para HTTP/2).</> },
  { icon: "reset", title: "URL temporal", text: <>Un subdominio aleatorio de <C>trycloudflare.com</C> que cambia cada vez y muere al cerrar el proceso.</> },
  { icon: "info", title: "Solo para pruebas", text: "Sin garantía de disponibilidad. Para producción se usa un túnel con nombre y tu dominio." },
];

function Como({ onNext }: { onNext: () => void }) {
  return (
    <>
      <H>¿Qué es un túnel temporal?</H>
      <Lead>
        Un <b className="font-semibold text-ctp-text">Quick Tunnel</b> de Cloudflare publica un servicio de tu máquina (por ejemplo <C>http://localhost:8080</C>) en una URL
        HTTPS pública, sin tocar el router ni el firewall. Sirve para enseñarle a alguien lo que estás haciendo, probar webhooks o abrir tu app desde el
        celular.
      </Lead>

      <TunnelAnimation />

      <div className="mt-6 grid gap-3 @2xl:grid-cols-2">
        {FACTS.map((f) => (
          <div key={f.title} className="flex gap-3 rounded-2xl border border-[var(--win-line)] bg-ctp-base p-3.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#f38020]/12 text-[#f38020]">
              <Icon name={f.icon} className="size-4" />
            </span>
            <div>
              <p className="text-[13px] font-medium">{f.title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-ctp-overlay1">{f.text}</p>
            </div>
          </div>
        ))}
      </div>

      <Callout tone="warn" title="Cualquiera con la URL entra">
        Lo que publiques queda abierto a quien tenga el enlace. No expongas paneles de administración, bases de datos ni nada con secretos. Si tu versión
        de cloudflared es 2026.9.2 o más nueva, puedes restringir el acceso por correo con <C>--allowed-mail</C> (mira la pestaña Comandos).
      </Callout>

      <NextButton label="Instalar cloudflared" onClick={onNext} />
    </>
  );
}

// ── Instalar ───────────────────────────────────────────────────────────
type Os = "mac" | "deb" | "rpm" | "bin" | "win" | "docker";

const OSES: { id: Os; label: string; title: string; lines: string[]; note?: ReactNode }[] = [
  {
    id: "mac",
    label: "macOS",
    title: "macOS con Homebrew",
    lines: ["brew install cloudflared"],
    note: (
      <>
        Sin Homebrew: descarga <C>cloudflared-darwin-arm64.tgz</C> (Apple Silicon) o <C>cloudflared-darwin-amd64.tgz</C> (Intel) desde los releases de GitHub.
      </>
    ),
  },
  {
    id: "deb",
    label: "Debian / Ubuntu",
    title: "Debian / Ubuntu (.deb)",
    lines: [
      "# x86_64. En ARM cambia amd64 por arm64",
      `curl -L -o cloudflared.deb ${GH}/cloudflared-linux-amd64.deb`,
      "sudo dpkg -i cloudflared.deb",
    ],
    note: (
      <>
        Si prefieres actualizar con <C>apt</C>, agrega el repositorio oficial siguiendo las instrucciones de{" "}
        <a href="https://pkg.cloudflare.com/" target="_blank" rel="noreferrer" className="text-accent hover:underline">
          pkg.cloudflare.com
        </a>
        .
      </>
    ),
  },
  {
    id: "rpm",
    label: "Fedora / RHEL",
    title: "Fedora / RHEL / CentOS (.rpm)",
    lines: ["# x86_64. En ARM64 cambia x86_64 por aarch64", `curl -L -o cloudflared.rpm ${GH}/cloudflared-linux-x86_64.rpm`, "sudo rpm -i cloudflared.rpm"],
  },
  {
    id: "bin",
    label: "Linux (binario)",
    title: "Cualquier Linux: binario suelto",
    lines: [
      "# Variantes: linux-amd64, linux-arm64, linux-arm, linux-386",
      `curl -L -o cloudflared ${GH}/cloudflared-linux-amd64`,
      "chmod +x cloudflared",
      "sudo mv cloudflared /usr/local/bin/",
    ],
  },
  {
    id: "win",
    label: "Windows",
    title: "Windows (PowerShell)",
    lines: ["winget install --id Cloudflare.cloudflared"],
    note: (
      <>
        Sin winget: descarga <C>cloudflared-windows-amd64.msi</C> desde los releases de GitHub. En Windows cloudflared <b className="font-medium">no se actualiza solo</b>, así que
        actualízalo a mano de vez en cuando.
      </>
    ),
  },
  {
    id: "docker",
    label: "Docker",
    title: "Docker (sin instalar nada)",
    lines: [
      "# Docker Desktop (macOS / Windows)",
      "docker run --rm cloudflare/cloudflared:latest tunnel --no-autoupdate --url http://host.docker.internal:8080",
      "# Linux: usa la red del host",
      "docker run --rm --network host cloudflare/cloudflared:latest tunnel --no-autoupdate --url http://localhost:8080",
    ],
    note: <>Dentro del contenedor, <C>localhost</C> es el propio contenedor. Por eso se usa <C>host.docker.internal</C> o <C>--network host</C>.</>,
  },
];

function detectOs(): Os {
  const ua = navigator.userAgent;
  if (/Windows/i.test(ua)) return "win";
  if (/Mac OS X|Macintosh/i.test(ua)) return "mac";
  if (/Linux/i.test(ua)) return "deb";
  return "mac";
}

function Instalar({ onNext }: { onNext: () => void }) {
  const [os, setOs] = useState<Os>(detectOs);
  const cur = OSES.find((o) => o.id === os)!;
  return (
    <>
      <H>Instalar cloudflared</H>
      <Lead>Es un solo ejecutable. Elige tu sistema (detecté el tuyo), copia y pega.</Lead>

      <div role="tablist" className="flex flex-wrap gap-1.5">
        {OSES.map((o) => (
          <button
            key={o.id}
            type="button"
            role="tab"
            aria-selected={os === o.id}
            onClick={() => setOs(o.id)}
            className={`rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors ${
              os === o.id ? "bg-accent text-white" : "bg-fg/[0.05] text-ctp-subtext0 hover:bg-fg/[0.1]"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>

      <div key={os} className="animate-fade">
        <Cmd title={cur.title} lines={cur.lines} />
        {cur.note && <p className="text-[12.5px] leading-relaxed text-ctp-overlay1">{cur.note}</p>}
      </div>

      <h3 className="mt-7 mb-1 text-[14px] font-semibold">Comprueba la instalación</h3>
      <Cmd lines={["cloudflared --version"]} />
      <p className="text-[12.5px] text-ctp-overlay1">
        Debe imprimir algo como <C>cloudflared version 2026.x.x</C>. Todas las descargas oficiales están en{" "}
        <a href="https://github.com/cloudflare/cloudflared/releases/latest" target="_blank" rel="noreferrer" className="text-accent hover:underline">
          github.com/cloudflare/cloudflared/releases
        </a>
        .
      </p>

      <NextButton label="Abrir mi primer túnel" onClick={onNext} />
    </>
  );
}

// ── Paso a paso ────────────────────────────────────────────────────────
const STEPS: { title: string; body: ReactNode; cmd?: string[]; cmdTitle?: string }[] = [
  {
    title: "Levanta tu app en local",
    body: <>Cualquier servidor HTTP sirve. Si no tienes uno a mano, este sirve la carpeta actual en el puerto 8080:</>,
    cmd: ["python3 -m http.server 8080", "# o tu proyecto: npm run dev (normalmente :3000)"],
  },
  {
    title: "Comprueba que responde",
    body: <>En otra terminal (o en otro panel de tmux). Si esto falla, el túnel dará 502.</>,
    cmd: ["curl -I http://localhost:8080"],
  },
  {
    title: "Abre el túnel",
    body: <>Apunta cloudflared al mismo puerto. Déjalo corriendo: el túnel vive mientras viva este proceso.</>,
    cmd: ["cloudflared tunnel --url http://localhost:8080"],
  },
  {
    title: "Copia la URL que aparece",
    body: (
      <>
        En la salida verás un recuadro con algo como <C>https://palabras-al-azar.trycloudflare.com</C>. Ábrela en el navegador o compártela. A veces tarda
        unos segundos en responder la primera vez.
      </>
    ),
  },
  {
    title: "Pruébala desde fuera",
    body: <>Desde el celular con datos móviles, o con curl:</>,
    cmd: ["curl -I https://palabras-al-azar.trycloudflare.com"],
  },
  {
    title: "Ciérralo",
    body: (
      <>
        <b className="font-medium text-ctp-text">Ctrl+C</b> en la terminal de cloudflared. La URL deja de funcionar al instante y la próxima vez tendrás otra.
      </>
    ),
  },
];

function Pasos() {
  return (
    <>
      <H>Tu primer túnel, paso a paso</H>
      <Lead>Unos 2 minutos. Necesitas cloudflared instalado y algo escuchando en un puerto local.</Lead>

      <ol className="relative">
        {STEPS.map((s, i) => (
          <li key={s.title} className="relative flex gap-4 pb-6 last:pb-0">
            {i < STEPS.length - 1 && <span className="absolute top-8 bottom-0 left-[15px] w-px bg-fg/10" />}
            <span className="relative z-10 grid size-8 shrink-0 place-items-center rounded-full bg-accent text-[13px] font-semibold text-white">{i + 1}</span>
            <div className="min-w-0 flex-1 pt-1">
              <p className="text-[14px] font-semibold">{s.title}</p>
              <p className="mt-1 text-[13px] leading-relaxed text-ctp-subtext1">{s.body}</p>
              {s.cmd && <Cmd lines={s.cmd} title={s.cmdTitle} />}
            </div>
          </li>
        ))}
      </ol>

      <h3 className="mt-8 mb-1 text-[15px] font-semibold tracking-tight">Si tu app es de desarrollo</h3>
      <p className="text-[13px] leading-relaxed text-ctp-subtext1">
        Algunos servidores de desarrollo rechazan peticiones que llegan con un dominio distinto de <C>localhost</C>. Autoriza los subdominios de trycloudflare:
      </p>
      <Cmd
        title="next.config.ts · Next.js (next dev)"
        lines={["# Dentro de la config de Next:", 'allowedDevOrigins: ["*.trycloudflare.com"],']}
      />
      <Cmd title="vite.config.ts · Vite" lines={["# Dentro de defineConfig({ ... }):", 'server: { allowedHosts: [".trycloudflare.com"] },']} />
      <p className="text-[12.5px] leading-relaxed text-ctp-overlay1">
        Otra opción, sin tocar la config: <C>--http-host-header localhost</C> hace que cloudflared le mande a tu app el Host <C>localhost</C>.
      </p>

      <Callout title="Combínalo con tmux">
        Deja la app en un panel y el túnel en otro (<C>C-a |</C> divide). O lanza el túnel en una sesión aparte con el comando de la pestaña Comandos y vuelve a
        él cuando quieras ver la URL.
      </Callout>
    </>
  );
}

// ── Comandos ───────────────────────────────────────────────────────────
const CHEATSHEET: { title: string; text: ReactNode; lines: string[] }[] = [
  { title: "Túnel básico", text: "Publica un puerto local en una URL temporal.", lines: ["cloudflared tunnel --url http://localhost:3000"] },
  {
    title: "Red que bloquea UDP / QUIC",
    text: <>Fuerza HTTP/2 por TCP 7844. Útil en redes corporativas o VPN.</>,
    lines: ["cloudflared tunnel --url http://localhost:3000 --protocol http2"],
  },
  {
    title: "App que valida el Host",
    text: "Le manda localhost como Host a tu app (Vite, webpack-dev-server, Django…).",
    lines: ["cloudflared tunnel --url http://localhost:5173 --http-host-header localhost"],
  },
  {
    title: "Origen HTTPS con certificado propio",
    text: "Si tu servicio local usa un certificado autofirmado.",
    lines: ["cloudflared tunnel --url https://localhost:8443 --no-tls-verify"],
  },
  {
    title: "Limitar el acceso por correo",
    text: "Requiere cloudflared 2026.9.2 o más nuevo. El visitante se autentica en el navegador.",
    lines: ["cloudflared tunnel --url http://localhost:3000 --allowed-mail tu@correo.com"],
  },
  {
    title: "En segundo plano y sacar la URL",
    text: "Guarda la salida en un archivo y extrae la URL con grep.",
    lines: [
      "nohup cloudflared tunnel --url http://localhost:3000 > tunel.log 2>&1 &",
      "sleep 5; grep -o 'https://[a-z0-9-]*\\.trycloudflare\\.com' tunel.log | head -1",
      "# Para cerrarlo:",
      'pkill -f "cloudflared tunnel --url"',
    ],
  },
  {
    title: "En una sesión de tmux",
    text: "El túnel sigue vivo aunque cierres la terminal. Entra con attach para ver la URL.",
    lines: ["tmux new -d -s tunel 'cloudflared tunnel --url http://localhost:3000'", "tmux attach -t tunel", "# Cerrarlo: tmux kill-session -t tunel"],
  },
  { title: "Ver más detalle", text: "Logs de depuración para diagnosticar.", lines: ["cloudflared tunnel --url http://localhost:3000 --loglevel debug"] },
  { title: "Actualizar", text: "Según cómo lo instalaste.", lines: ["brew upgrade cloudflared", "# Binario suelto en Linux:", "sudo cloudflared update"] },
];

const PROBLEMS: { error: string; fix: ReactNode }[] = [
  { error: "502 Bad Gateway", fix: <>Tu app no está corriendo o el puerto es otro. Comprueba con <C>curl -I http://localhost:PUERTO</C>.</> },
  {
    error: "No conecta en la red de la oficina",
    fix: (
      <>
        Hace falta salida al puerto <C>7844</C> (TCP y UDP). Prueba <C>--protocol http2</C>. Para revisar el DNS: <C>dig A region1.v2.argotunnel.com</C>.
      </>
    ),
  },
  { error: "429 Too Many Requests", fix: "Cada Quick Tunnel admite hasta 200 peticiones en curso a la vez. Las demás reciben 429." },
  { error: "Server-Sent Events no llegan", fix: "Los Quick Tunnels no soportan SSE. Para eso necesitas un túnel con nombre." },
  { error: "“Blocked cross-origin request” en Next dev", fix: <>Agrega <C>allowedDevOrigins: [&quot;*.trycloudflare.com&quot;]</C> en next.config.</> },
  { error: "La URL cambió", fix: "Es lo normal: cambia en cada arranque. Para una URL fija usa un túnel con nombre y tu propio dominio." },
];

function Comandos() {
  return (
    <>
      <H>Comandos útiles</H>
      <Lead>Variantes del mismo comando para los casos más comunes. Cambia el puerto por el de tu app.</Lead>

      <div className="grid gap-x-5 @3xl:grid-cols-2">
        {CHEATSHEET.map((c) => (
          <div key={c.title} className="mb-2">
            <p className="text-[13.5px] font-semibold">{c.title}</p>
            <p className="text-[12.5px] text-ctp-overlay1">{c.text}</p>
            <Cmd lines={c.lines} />
          </div>
        ))}
      </div>

      <h3 className="mt-6 mb-3 text-[15px] font-semibold tracking-tight">Problemas frecuentes</h3>
      <div className="overflow-hidden rounded-2xl border border-[var(--win-line)]">
        {PROBLEMS.map((p) => (
          <div key={p.error} className="grid gap-1 border-b border-[var(--win-line)] px-4 py-3 last:border-b-0 @xl:grid-cols-[220px_1fr] @xl:gap-4">
            <p className="text-[13px] font-medium">{p.error}</p>
            <p className="text-[12.5px] leading-relaxed text-ctp-subtext1">{p.fix}</p>
          </div>
        ))}
      </div>

      <p className="mt-6 text-xs text-ctp-overlay1">
        Para algo permanente (URL fija, tu dominio, control de acceso) Cloudflare recomienda un túnel con nombre:{" "}
        <C>cloudflared tunnel login</C> → <C>cloudflared tunnel create</C>. Los Quick Tunnels son solo para pruebas y desarrollo.
      </p>
    </>
  );
}

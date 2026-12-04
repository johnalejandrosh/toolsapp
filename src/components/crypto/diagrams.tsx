"use client";

import { useState } from "react";
import { PBKDF2_ITERATIONS } from "@/lib/crypto-tools";
import { DiagramCard, Dot, Glyph, Packets, path, SpinRing, SvgNode, Wire, type Pt } from "./anim";

/** Diagramas animados que encabezan cada pestaña de Cripto y reaccionan a lo que haces. */

const snip = (s: string, n = 15) => (s.length > n ? `${s.slice(0, n)}…` : s);
const curve = (a: Pt, b: Pt) => `M${a.x} ${a.y} C ${(a.x + b.x) / 2} ${a.y}, ${(a.x + b.x) / 2} ${b.y}, ${b.x} ${b.y}`;

// ── Par de llaves ────────────────────────────────────────────────────────
export type KeysPhase = "idle" | "busy" | "done";

const K = { rand: { x: 74, y: 104 }, gen: { x: 262, y: 104 }, priv: { x: 454, y: 58 }, pub: { x: 454, y: 150 } } satisfies Record<string, Pt>;
const DESTS = [
  { y: 108, label: "GitHub / GitLab" },
  { y: 150, label: "servidor (SSH)" },
  { y: 192, label: "un colega" },
];
const ZONE_X = 540;

export function KeysDiagram({ phase, algo, family }: { phase: KeysPhase; algo: string; family: string }) {
  const busy = phase === "busy";
  const done = phase === "done";
  const exchange = family === "x25519";
  return (
    <DiagramCard
      label={busy ? "Generando" : done ? "Listo" : "Cómo funciona"}
      caption={
        busy
          ? `Tomando bits al azar del sistema y calculando el par ${algo}…`
          : done
            ? "Listo. La privada (roja) se queda en tu equipo; solo la pública (verde) viaja a servidores, GitHub o colegas."
            : exchange
              ? "Del azar salen dos llaves unidas matemáticamente. Con X25519, tu privada y la pública del otro producen el mismo secreto compartido."
              : "Del azar salen dos llaves unidas matemáticamente. La privada firma y nunca sale de tu equipo; la pública solo verifica, así que la puedes repartir."
      }
    >
      <svg viewBox="0 0 720 220" className="h-auto w-full" role="img" aria-label="Generación de un par de llaves: la privada se queda, la pública se comparte">
        {/* Zonas */}
        <rect x="6" y="6" width={ZONE_X - 12} height="208" rx="16" className="fill-fg/[0.025]" />
        <rect x={ZONE_X + 6} y="6" width={720 - ZONE_X - 12} height="208" rx="16" className="fill-accent/[0.04]" />
        <text x="22" y="28" className="fill-ctp-overlay1 text-[10.5px] font-semibold tracking-[0.12em]">
          TU EQUIPO
        </text>
        <text x={ZONE_X + 22} y="28" className="fill-ctp-overlay1 text-[10.5px] font-semibold tracking-[0.12em]">
          AFUERA
        </text>
        <line x1={ZONE_X} y1="16" x2={ZONE_X} y2="204" strokeWidth="1.5" strokeDasharray="5 6" className="stroke-fg/20" />

        {/* Conexiones */}
        <Wire d={path({ x: K.rand.x + 58, y: K.rand.y }, { x: K.gen.x - 70, y: K.gen.y })} tone="accent" flow={busy} />
        <Wire d={curve({ x: K.gen.x + 70, y: K.gen.y }, { x: K.priv.x - 72, y: K.priv.y })} tone="secret" faint={busy} />
        <Wire d={curve({ x: K.gen.x + 70, y: K.gen.y }, { x: K.pub.x - 72, y: K.pub.y })} tone="public" faint={busy} />
        {DESTS.map((d) => (
          <Wire key={d.y} d={curve({ x: K.pub.x + 72, y: K.pub.y }, { x: 572, y: d.y })} tone="public" faint={!done} />
        ))}

        {/* La privada no cruza */}
        <g transform={`translate(${ZONE_X} ${K.priv.y})`}>
          <circle r="10" className="fill-ctp-base" stroke="#e5484d" strokeWidth="1.5" />
          <path d="M-3.5 -3.5 L3.5 3.5 M3.5 -3.5 L-3.5 3.5" stroke="#e5484d" strokeWidth="2" strokeLinecap="round" />
        </g>
        <text x={ZONE_X + 18} y={K.priv.y + 4} className="text-[10.5px] font-medium" fill="#e5484d">
          la privada nunca sale
        </text>

        {/* Paquetes: bits al azar → algoritmo → llaves → afuera */}
        <g key={phase}>
          <Packets d={path({ x: K.rand.x + 58, y: K.rand.y }, { x: K.gen.x - 70, y: K.gen.y })} dur={busy ? 0.55 : 1.6} count={busy ? 4 : 2}>
            {(i) => <Glyph char={i % 2 ? "1" : "0"} tone="accent" />}
          </Packets>
          {!busy && (
            <>
              <Packets d={curve({ x: K.gen.x + 70, y: K.gen.y }, { x: K.priv.x - 72, y: K.priv.y })} dur={1.6} delay={0.8}>
                {() => <Dot tone="secret" />}
              </Packets>
              <Packets d={curve({ x: K.gen.x + 70, y: K.gen.y }, { x: K.pub.x - 72, y: K.pub.y })} dur={1.6} delay={0.8}>
                {() => <Dot tone="public" />}
              </Packets>
              {DESTS.map((d, i) => (
                <Packets key={d.y} d={curve({ x: K.pub.x + 72, y: K.pub.y }, { x: 572, y: d.y })} dur={1.8} delay={1.6 + i * 0.35}>
                  {() => <Dot tone="public" r={4.5} />}
                </Packets>
              ))}
            </>
          )}
        </g>

        {/* Nodos */}
        <SvgNode at={K.rand} w={116} icon="sparkle" title="Azar" sub="del sistema" active={busy} />
        {busy && <SpinRing at={K.gen} w={140} fast />}
        <SvgNode at={K.gen} w={140} icon="gear" title={algo} sub={busy ? "calculando…" : "genera el par"} active={busy} />
        <SvgNode at={K.priv} w={144} icon="lock" title="Llave privada" sub={exchange ? "acuerda secretos" : "firma · solo tú"} tone="secret" active={done} dim={busy} />
        <SvgNode at={K.pub} w={144} icon="share" title="Llave pública" sub={exchange ? "se la das al otro" : "verifica firmas"} tone="public" active={done} dim={busy} />
        {done && (
          <g className="animate-pop">
            <Check at={{ x: K.priv.x + 68, y: K.priv.y - 22 }} color="#e5484d" />
            <Check at={{ x: K.pub.x + 68, y: K.pub.y - 22 }} color="#22a55b" />
          </g>
        )}
        {DESTS.map((d) => (
          <Pill key={d.y} at={{ x: 630, y: d.y }} label={d.label} on={done} />
        ))}
      </svg>
    </DiagramCard>
  );
}

function Check({ at, color }: { at: Pt; color: string }) {
  return (
    <g transform={`translate(${at.x} ${at.y})`}>
      <circle r="9" fill={color} />
      <path d="M-4 0.5 L-1.2 3.2 L4 -2.6" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

function Pill({ at, label, on }: { at: Pt; label: string; on: boolean }) {
  return (
    <g>
      <rect
        x={at.x - 58}
        y={at.y - 14}
        width="116"
        height="28"
        rx="14"
        strokeWidth="1"
        className="fill-ctp-base transition-[stroke] duration-300"
        style={{ stroke: on ? "#22a55b" : "color-mix(in oklab, currentColor 18%, transparent)" }}
      />
      <text x={at.x} y={at.y + 4} textAnchor="middle" className="fill-ctp-subtext1 text-[10.5px]">
        {label}
      </text>
    </g>
  );
}

// ── Cifrar ───────────────────────────────────────────────────────────────
const E = { src: { x: 96, y: 62 }, aes: { x: 360, y: 62 }, dst: { x: 624, y: 62 }, pwd: { x: 96, y: 168 }, kdf: { x: 360, y: 168 }, salt: { x: 624, y: 168 } } satisfies Record<string, Pt>;
const NW = 168;
const CIPHER_GLYPHS = "x9Q#fZ2k";

export function EncryptDiagram({ mode, input, hasPassword, output, busy }: { mode: "cifrar" | "descifrar"; input: string; hasPassword: boolean; output: string | null; busy: boolean }) {
  const enc = mode === "cifrar";
  const plain = (enc ? input : (output ?? "")).replace(/\s+/g, "") || "hola";
  const cipher = (enc ? (output ?? "").replace(/^tbx1\./, "") : input.replace(/^tbx1\./, "")).replace(/[^A-Za-z0-9+/]/g, "") || CIPHER_GLYPHS;
  const inChars = enc ? plain : cipher;
  const outChars = enc ? cipher : plain;
  const left = (a: Pt) => ({ x: a.x - NW / 2, y: a.y });
  const right = (a: Pt) => ({ x: a.x + NW / 2, y: a.y });

  return (
    <DiagramCard
      label={busy ? "Trabajando" : output !== null ? "Listo" : "Cómo funciona"}
      caption={
        busy
          ? `PBKDF2 está dando ${PBKDF2_ITERATIONS.toLocaleString("es")} vueltas a tu contraseña: es lento a propósito, para frenar a quien intente adivinarla.`
          : output !== null
            ? enc
              ? "Cifrado. Las letras salen convertidas en ruido; la sal y el IV viajan dentro del resultado para poder descifrarlo después."
              : "Descifrado. GCM comprobó el sello: si alguien hubiera cambiado un solo carácter, habría fallado."
            : enc
              ? "Tu contraseña se convierte en una llave de 256 bits (PBKDF2) y AES-GCM usa esa llave para convertir el texto en ruido y sellarlo."
              : "Con la misma contraseña y la sal guardada dentro del cifrado se recalcula la misma llave, y AES-GCM devuelve el texto original."
      }
    >
      <svg viewBox="0 0 720 222" className="h-auto w-full" role="img" aria-label="Cifrado con contraseña: PBKDF2 deriva la llave y AES-GCM cifra el texto">
        {/* Conexiones */}
        <Wire d={path(right(E.src), left(E.aes))} tone={enc ? "accent" : "warn"} flow={!!input} />
        <Wire d={path(right(E.aes), left(E.dst))} tone={enc ? "warn" : "accent"} faint={output === null && !busy} />
        <Wire d={path(right(E.pwd), left(E.kdf))} tone="secret" flow={hasPassword} faint={!hasPassword} />
        <Wire d={path({ x: E.kdf.x, y: E.kdf.y - 27 }, { x: E.aes.x, y: E.aes.y + 27 })} tone="secret" flow={busy} />
        <Wire d={path(left(E.salt), right(E.kdf))} tone="plain" />
        {enc && <Wire d={path({ x: E.salt.x, y: E.salt.y - 27 }, { x: E.dst.x, y: E.dst.y + 27 })} tone="plain" />}
        <rect x={E.kdf.x + 6} y={(E.aes.y + E.kdf.y) / 2 - 10} width="104" height="20" rx="10" className="fill-ctp-base" />
        <text x={E.kdf.x + 12} y={(E.aes.y + E.kdf.y) / 2 + 4} className="text-[10.5px] font-medium" fill="#e5484d">
          llave de 256 bits
        </text>
        {enc && (
          <text x={E.dst.x + 8} y={(E.aes.y + E.kdf.y) / 2 + 4} className="fill-ctp-overlay1 text-[10px]">
            van incluidos
          </text>
        )}

        {/* Paquetes */}
        <g key={busy ? "busy" : "idle"}>
          <Packets d={path(right(E.src), left(E.aes))} dur={1.6} count={3}>
            {(i) => <Glyph char={inChars[i % inChars.length]} tone={enc ? "accent" : "warn"} />}
          </Packets>
          <Packets d={path(right(E.aes), left(E.dst))} dur={1.6} count={3} delay={0.8}>
            {(i) => <Glyph char={outChars[(i * 3) % outChars.length]} tone={enc ? "warn" : "accent"} />}
          </Packets>
          {hasPassword && (
            <Packets d={path(right(E.pwd), left(E.kdf))} dur={1.4} count={2}>
              {() => <Glyph char="•" tone="secret" />}
            </Packets>
          )}
          <Packets d={path({ x: E.kdf.x, y: E.kdf.y - 27 }, { x: E.aes.x, y: E.aes.y + 27 })} dur={busy ? 0.5 : 1.4} count={busy ? 2 : 1} delay={0.4}>
            {() => <Dot tone="secret" r={5} />}
          </Packets>
        </g>

        {/* Nodos */}
        <SvgNode at={E.src} w={NW} icon={enc ? "pencil" : "lock"} title={enc ? "Texto" : "Cifrado"} sub={input ? snip(input) : enc ? "escribe algo…" : "pega el cifrado…"} mono={!enc} active={!!input} />
        <SvgNode at={E.aes} w={NW} icon="lock" title="AES-256-GCM" sub={enc ? "cifra y sella" : "abre y comprueba"} active={busy || output !== null} />
        <SvgNode
          at={E.dst}
          w={NW}
          icon={enc ? "lock" : "check"}
          title={enc ? "Cifrado" : "Texto"}
          sub={output !== null ? snip(output) : "—"}
          mono={enc}
          tone={output !== null ? "public" : "accent"}
          active={output !== null}
        />
        <SvgNode at={E.pwd} w={NW} icon="keyboard" title="Contraseña" sub={hasPassword ? "••••••••" : "sin escribir"} tone="secret" active={hasPassword} />
        {busy && <SpinRing at={E.kdf} w={NW} tone="secret" fast />}
        <SvgNode at={E.kdf} w={NW} icon="reset" title="PBKDF2-SHA256" sub={`${PBKDF2_ITERATIONS.toLocaleString("es")} vueltas`} tone="secret" active={busy} />
        <SvgNode at={E.salt} w={NW} icon="sparkle" title="Sal + IV" sub={enc ? "al azar en cada cifrado" : "leídos del cifrado"} tone="plain" />
      </svg>
    </DiagramCard>
  );
}

// ── Hash ─────────────────────────────────────────────────────────────────
const HS = { in: { x: 92, y: 66 }, mix: { x: 360, y: 66 }, out: { x: 628, y: 66 } } satisfies Record<string, Pt>;
const HW = 160;
const BLOCKS = [22, 8, 15, 30, 11];

export function HashDiagram({ source, size, hex, hmac, bytes }: { source: string; size: number | null; hex: string | null; hmac: boolean; bytes: Uint8Array | null }) {
  const sizeLabel = size === null ? "vacía" : size < 1024 ? `${size} bytes` : `${(size / 1024).toLocaleString("es", { maximumFractionDigits: 1 })} KB`;
  const back = `M${HS.out.x} ${HS.out.y + 27} C ${HS.out.x} 150, ${HS.in.x} 150, ${HS.in.x} ${HS.in.y + 27}`;
  return (
    <DiagramCard
      label="Cómo funciona"
      caption={
        hmac
          ? "HMAC mezcla tu llave secreta con el mensaje: sin la llave nadie puede producir la misma firma, aunque conozca el texto."
          : "Entra cualquier cantidad de datos y siempre sale una huella del mismo tamaño. Igual entrada → igual hash; no hay forma de volver atrás."
      }
      footer={<Avalanche bytes={bytes} />}
    >
      <svg viewBox="0 0 720 176" className="h-auto w-full" role="img" aria-label="Una función hash convierte datos de cualquier tamaño en una huella fija">
        <Wire d={path({ x: HS.in.x + HW / 2, y: HS.in.y }, { x: HS.mix.x - HW / 2, y: HS.mix.y })} tone="accent" flow={size !== null} />
        <Wire d={path({ x: HS.mix.x + HW / 2, y: HS.mix.y }, { x: HS.out.x - HW / 2, y: HS.out.y })} tone="public" faint={!hex} />

        <text x={(HS.in.x + HS.mix.x) / 2} y={HS.in.y - 12} textAnchor="middle" className="fill-ctp-overlay1 text-[10px]">
          cualquier tamaño
        </text>
        <text x={(HS.mix.x + HS.out.x) / 2} y={HS.in.y - 12} textAnchor="middle" className="fill-ctp-overlay1 text-[10px]">
          siempre 32 bytes
        </text>

        {/* No se puede volver */}
        <path d={back} fill="none" strokeWidth="1.5" strokeDasharray="4 5" stroke="#e5484d" opacity="0.5" />
        <path d={`M${HS.in.x - 5} ${HS.in.y + 36} L${HS.in.x} ${HS.in.y + 28} L${HS.in.x + 5} ${HS.in.y + 36}`} fill="none" stroke="#e5484d" strokeWidth="1.5" opacity="0.6" />
        <g transform={`translate(${HS.mix.x} 136)`}>
          <circle r="10" className="fill-ctp-base" stroke="#e5484d" strokeWidth="1.5" />
          <path d="M-3.5 -3.5 L3.5 3.5 M3.5 -3.5 L-3.5 3.5" stroke="#e5484d" strokeWidth="2" strokeLinecap="round" />
        </g>
        <text x={HS.mix.x} y="164" textAnchor="middle" className="text-[10.5px] font-medium" fill="#e5484d">
          no se puede volver atrás: del hash no sale el texto
        </text>

        {/* Bloques de cualquier tamaño entran; salen cuadros iguales */}
        {size !== null && (
          <>
            <Packets d={path({ x: HS.in.x + HW / 2, y: HS.in.y }, { x: HS.mix.x - HW / 2, y: HS.mix.y })} dur={1.5} count={BLOCKS.length}>
              {(i) => <rect x={-BLOCKS[i] / 2} y="-6" width={BLOCKS[i]} height="12" rx="3" fill="var(--os-accent)" opacity="0.85" />}
            </Packets>
            <Packets d={path({ x: HS.mix.x + HW / 2, y: HS.mix.y }, { x: HS.out.x - HW / 2, y: HS.out.y })} dur={1.5} count={2} delay={0.75}>
              {() => <rect x="-7" y="-7" width="14" height="14" rx="3.5" fill="#22a55b" />}
            </Packets>
          </>
        )}

        <SvgNode at={HS.in} w={HW} icon={source === "archivo" ? "download" : "pencil"} title="Entrada" sub={sizeLabel} active={size !== null} />
        <SpinRing at={HS.mix} w={HW} />
        <SvgNode at={HS.mix} w={HW} icon="command" title={hmac ? "HMAC-SHA-256" : "SHA-256"} sub={hmac ? "mensaje + llave" : "64 rondas"} />
        <SvgNode at={HS.out} w={HW} icon="check" title="Hash" sub={hex ? snip(hex, 14) : "aún sin datos"} mono={!!hex} tone="public" active={!!hex} />
      </svg>
    </DiagramCard>
  );
}

/** Cuántos bits del SHA-256 cambiaron con tu última edición: lo ideal es ~50 % (efecto avalancha). */
function Avalanche({ bytes }: { bytes: Uint8Array | null }) {
  const [s, setS] = useState<{ cur: Uint8Array | null; prev: Uint8Array | null }>({ cur: bytes, prev: null });
  if (s.cur !== bytes) setS({ cur: bytes, prev: s.cur });
  const { prev } = s;

  if (!bytes || !prev || prev.length !== bytes.length) {
    return (
      <p className="border-t border-[var(--win-line)] px-4 py-2.5 text-[12px] text-ctp-overlay1">
        <b className="font-semibold text-ctp-text">Efecto avalancha:</b> cambia una sola letra de la entrada y mira cuántos bits del hash cambian.
      </p>
    );
  }

  const changed: boolean[] = [];
  let bits = 0;
  for (let i = 0; i < bytes.length; i++) {
    const x = bytes[i] ^ prev[i];
    for (let b = 7; b >= 0; b--) changed.push(((x >> b) & 1) === 1);
    bits += changed.slice(-8).filter(Boolean).length;
  }
  const total = bytes.length * 8;
  const pct = Math.round((bits / total) * 100);

  return (
    <div className="border-t border-[var(--win-line)] px-4 py-2.5">
      <p className="mb-2 text-[12px] text-ctp-overlay1">
        <b className="font-semibold text-ctp-text">Efecto avalancha:</b> tu último cambio alteró <b className="font-semibold text-accent tabular-nums">{bits}</b> de {total} bits del SHA-256 (
        <span className="tabular-nums">{pct}%</span>). Lo ideal es cerca del 50 %: el resultado no se parece en nada al anterior.
      </p>
      <div className="grid grid-cols-[repeat(64,minmax(0,1fr))] gap-[2px]" aria-hidden>
        {changed.map((c, i) => (
          <span
            key={`${bits}-${i}`}
            className={`h-1.5 rounded-[1px] ${c ? "animate-pop bg-accent" : "bg-fg/[0.08]"}`}
            style={c ? { animationDelay: `${(i % 64) * 4}ms` } : undefined}
          />
        ))}
      </div>
    </div>
  );
}

// ── Aleatorio ────────────────────────────────────────────────────────────
const GRID = 128;
const LOG10_2 = Math.log10(2);
const GUESSES_PER_SEC = 1e10;

const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const sup = (n: number) => Array.from(String(n), (d) => SUP[Number(d)]).join("");

/** Tiempo medio para adivinarla probando GUESSES_PER_SEC claves por segundo, en palabras. */
function crackTime(bits: number) {
  if (bits <= 0) return "al instante";
  const log10s = (bits - 1) * LOG10_2 - Math.log10(GUESSES_PER_SEC);
  const s = 10 ** log10s;
  if (log10s < 0) return "menos de un segundo";
  if (s < 60) return `${Math.round(s)} segundos`;
  if (s < 3600) return `${Math.round(s / 60)} minutos`;
  if (s < 86400) return `${Math.round(s / 3600)} horas`;
  const log10y = log10s - Math.log10(31_557_600);
  if (log10y < 0) return `${Math.round(s / 86400)} días`;
  const y = 10 ** log10y;
  if (log10y < 3) return `${Math.round(y)} años`;
  if (log10y < 6) return `${Math.round(y / 1e3)} mil años`;
  if (log10y < 9) return `${Math.round(y / 1e6)} millones de años`;
  if (log10y < 12) return `${Math.round(y / 1e9).toLocaleString("es")} mil millones de años`;
  return `10${sup(Math.floor(log10y))} años`;
}

export function EntropyViz({ bits, color, label }: { bits: number; color: string; label: string }) {
  const universe = (bits - 1) * LOG10_2 - Math.log10(GUESSES_PER_SEC) - Math.log10(31_557_600) > Math.log10(1.38e10);
  return (
    <DiagramCard
      label="Entropía"
      caption={
        <>
          Cada cuadro es un bit impredecible sacado de <code className="font-mono text-[11.5px]">crypto.getRandomValues</code>. Cada bit extra <b className="font-semibold text-ctp-text">duplica</b> las combinaciones que habría que probar.
        </>
      }
    >
      <div className="px-1 pb-3">
        <div className="mb-2.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-[22px] font-semibold tracking-tight tabular-nums" style={{ color }}>
            {bits}
            <span className="ml-1 text-[12px] font-medium text-ctp-overlay1">bits</span>
          </span>
          <span className="text-[12px] text-ctp-overlay1">
            ≈ 2<sup>{bits}</sup> combinaciones · <b style={{ color }}>{label}</b>
          </span>
        </div>
        <div className="grid grid-cols-[repeat(32,minmax(0,1fr))] gap-[3px]" aria-hidden>
          {Array.from({ length: GRID }, (_, i) => {
            const on = i < bits;
            return (
              <span
                key={i}
                className={`aspect-square rounded-[3px] transition-colors duration-300 ${on ? "animate-[bit-flicker_1.8s_ease-in-out_infinite]" : ""}`}
                style={{
                  background: on ? color : "color-mix(in oklab, currentColor 8%, transparent)",
                  transitionDelay: `${(i % 32) * 6}ms`,
                  animationDelay: on ? `-${(i * 397) % 1800}ms` : undefined,
                }}
              />
            );
          })}
        </div>
        {bits > GRID && <p className="mt-1.5 text-right text-[11px] text-ctp-overlay1">+{bits - GRID} bits más de los que caben aquí</p>}
        <div className="mt-3 flex items-center gap-2.5 rounded-xl bg-fg/[0.04] px-3 py-2 text-[12px] text-ctp-subtext1">
          <span className="text-[16px]" aria-hidden>
            ⏱
          </span>
          <span>
            Probando 10 mil millones por segundo, adivinarla tomaría en promedio <b className="font-semibold text-ctp-text">{crackTime(bits)}</b>
            {universe && <span className="text-ctp-overlay1"> (más que la edad del universo)</span>}.
          </span>
        </div>
      </div>
    </DiagramCard>
  );
}

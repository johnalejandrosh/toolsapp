"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/icons";
import { encryptText, toB64, toHex, utf8 } from "@/lib/crypto-tools";

/**
 * Sección "Aprender" de Cripto: guía por capítulos con diagramas y demos en vivo.
 * `onTry` lleva a la herramienta relacionada con el capítulo.
 */
export type ToolTab = "llaves" | "cifrar" | "hash" | "aleatorio";
export type TopicId = "basicos" | "simetrico" | "asimetrico" | "algoritmos" | "formatos" | "ssh" | "hash" | "hmac" | "aleatorio" | "practicas";

type Topic = { id: TopicId; title: string; summary: string; icon: IconName; tool?: { tab: ToolTab; label: string }; body: () => ReactNode };

// ── Bloques de contenido ─────────────────────────────────────────────────
const H = ({ children }: { children: ReactNode }) => <h3 className="mt-7 mb-2 text-[15px] font-semibold tracking-tight first:mt-0">{children}</h3>;
const P = ({ children }: { children: ReactNode }) => <p className="mb-3 text-[13.5px] leading-relaxed text-ctp-subtext1">{children}</p>;
const C = ({ children }: { children: ReactNode }) => <code className="rounded-md bg-fg/[0.06] px-1.5 py-0.5 font-mono text-[12px] text-ctp-text">{children}</code>;
const B = ({ children, className = "text-ctp-text" }: { children: ReactNode; className?: string }) => <b className={`font-semibold ${className}`}>{children}</b>;

function List({ items }: { items: ReactNode[] }) {
  return (
    <ul className="mb-3 space-y-1.5">
      {items.map((it, i) => (
        <li key={i} className="flex gap-2.5 text-[13.5px] leading-relaxed text-ctp-subtext1">
          <span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-accent" />
          <span>{it}</span>
        </li>
      ))}
    </ul>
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

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="my-4 overflow-x-auto rounded-2xl border border-[var(--win-line)]">
      <table className="w-full text-left text-[12.5px]">
        <thead className="bg-fg/[0.04] text-[11.5px] text-ctp-overlay1">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-3.5 py-2 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-[var(--win-line)]">
              {r.map((c, j) => (
                <td key={j} className={`px-3.5 py-2 align-top ${j === 0 ? "font-medium text-ctp-text" : "text-ctp-subtext1"}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Diagrama de flujo horizontal: cajas unidas por flechas con etiqueta. */
function Flow({ steps }: { steps: { box: string; sub?: string; tone?: "plain" | "secret" | "public" | "accent"; arrow?: string }[] }) {
  const tones = {
    plain: "bg-fg/[0.05] text-ctp-text",
    secret: "bg-[#e5484d]/10 text-[#e5484d]",
    public: "bg-[#22a55b]/10 text-[#22a55b]",
    accent: "bg-accent/10 text-accent",
  };
  return (
    <div className="my-4 flex flex-wrap items-center gap-y-3 rounded-2xl border border-[var(--win-line)] px-4 py-4">
      {steps.map((s, i) => (
        <div key={i} className="flex items-center">
          <div className={`rounded-xl px-3 py-2 text-center ${tones[s.tone ?? "plain"]}`}>
            <p className="text-[12.5px] font-semibold whitespace-nowrap">{s.box}</p>
            {s.sub && <p className="text-[10.5px] whitespace-nowrap opacity-80">{s.sub}</p>}
          </div>
          {s.arrow !== undefined && (
            <div className="mx-2 flex flex-col items-center text-ctp-overlay1">
              <span className="text-[10.5px] whitespace-nowrap">{s.arrow}</span>
              <span className="text-base leading-none">→</span>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function Demo({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="my-5 overflow-hidden rounded-2xl border border-accent/30">
      <p className="flex items-center gap-2 bg-accent/[0.07] px-4 py-2 text-[12px] font-semibold text-accent">
        <Icon name="bolt" className="size-3.5" />
        Demo en vivo · {title}
      </p>
      <div className="p-4">{children}</div>
    </div>
  );
}

const demoInput = "h-9 w-full rounded-xl border border-fg/[0.1] bg-ctp-base px-3 font-mono text-[12.5px] outline-none focus:border-accent";

// ── Demos ────────────────────────────────────────────────────────────────
function Base64Demo() {
  const [text, setText] = useState("mi contraseña secreta");
  const b64 = toB64(utf8(text));
  let back = "";
  try {
    back = new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
  } catch {}
  return (
    <Demo title="Base64 no es cifrado">
      <input value={text} onChange={(e) => setText(e.target.value)} className={demoInput} />
      <div className="mt-3 grid gap-2 text-[12px]">
        <p>
          <span className="text-ctp-overlay1">Codificado en Base64: </span>
          <code className="font-mono break-all text-ctp-text">{b64}</code>
        </p>
        <p>
          <span className="text-ctp-overlay1">Cualquiera lo revierte, sin llave: </span>
          <code className="font-mono break-all text-[#e5484d]">{back}</code>
        </p>
      </div>
    </Demo>
  );
}

async function sha256Hex(s: string) {
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", utf8(s) as BufferSource)));
}

function AvalancheDemo() {
  const [a, setA] = useState("Hola mundo");
  const [b, setB] = useState("Hola mundo!");
  const [ha, setHa] = useState("");
  const [hb, setHb] = useState("");
  useEffect(() => {
    let alive = true;
    Promise.all([sha256Hex(a), sha256Hex(b)]).then(([x, y]) => {
      if (!alive) return;
      setHa(x);
      setHb(y);
    });
    return () => {
      alive = false;
    };
  }, [a, b]);

  // Porcentaje de bits distintos entre ambos resúmenes
  let diffBits = 0;
  for (let i = 0; i < Math.min(ha.length, hb.length); i++) {
    let x = parseInt(ha[i], 16) ^ parseInt(hb[i], 16);
    while (x) {
      diffBits += x & 1;
      x >>= 1;
    }
  }
  const pct = ha && hb ? Math.round((diffBits / 256) * 100) : 0;

  return (
    <Demo title="efecto avalancha">
      <div className="grid gap-3">
        {[
          [a, setA, ha],
          [b, setB, hb],
        ].map(([val, set, h], i) => (
          <div key={i}>
            <input value={val as string} onChange={(e) => (set as (v: string) => void)(e.target.value)} className={demoInput} />
            <p className="mt-1.5 font-mono text-[11px] leading-relaxed break-all">
              {(h as string).split("").map((ch, k) => (
                <span key={k} className={ha[k] !== hb[k] ? "text-accent" : "text-ctp-overlay1"}>
                  {ch}
                </span>
              ))}
            </p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[12px] text-ctp-subtext1">
        {a === b ? (
          "Mismo texto → mismo hash, siempre."
        ) : (
          <>
            Cambiaste muy poco y cambió el <B>{pct}%</B> de los bits ({diffBits} de 256). Un buen hash ronda el 50 %: no se puede deducir nada del original.
          </>
        )}
      </p>
    </Demo>
  );
}

function SaltDemo() {
  const [outs, setOuts] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    setOuts(await Promise.all([encryptText("hola", "1234"), encryptText("hola", "1234")]));
    setBusy(false);
  };
  return (
    <Demo title="mismo texto, misma contraseña, distinto resultado">
      <p className="mb-3 text-[12.5px] text-ctp-subtext1">
        Cifra <C>hola</C> dos veces con la contraseña <C>1234</C>:
      </p>
      <button type="button" onClick={run} disabled={busy} className="mb-3 inline-flex h-8 items-center gap-2 rounded-full bg-accent px-3.5 text-[12.5px] font-medium text-white disabled:opacity-60">
        {busy ? "Cifrando…" : "Cifrar dos veces"}
      </button>
      {outs.map((o, i) => {
        const [prefix, salt, iv, ct] = o.split(".");
        return (
          <p key={i} className="mb-1.5 font-mono text-[11px] leading-relaxed break-all">
            <span className="text-ctp-overlay1">{prefix}.</span>
            <span className="text-[#d97706]" title="sal">
              {salt}
            </span>
            <span className="text-ctp-overlay1">.</span>
            <span className="text-[#0ea5e9]" title="IV">
              {iv}
            </span>
            <span className="text-ctp-overlay1">.</span>
            <span className="text-accent" title="cifrado + etiqueta">
              {ct}
            </span>
          </p>
        );
      })}
      {outs.length > 0 && (
        <p className="mt-2 text-[11.5px] text-ctp-overlay1">
          <span className="text-[#d97706]">■ sal</span> · <span className="text-[#0ea5e9]">■ IV</span> · <span className="text-accent">■ cifrado + etiqueta GCM</span> — todo distinto, y ambos se descifran a “hola”.
        </p>
      )}
    </Demo>
  );
}

function EntropyDemo() {
  const [len, setLen] = useState(12);
  const [charset, setCharset] = useState(62);
  const bits = Math.round(len * Math.log2(charset));
  // A 100 mil millones de intentos por segundo (equipo dedicado, hash rápido)
  const seconds = Math.pow(2, bits - 1) / 1e11;
  const human =
    seconds < 1
      ? "menos de un segundo"
      : seconds < 3600
        ? `${Math.round(seconds / 60)} minutos`
        : seconds < 86400 * 365
          ? `${Math.round(seconds / 86400)} días`
          : seconds < 86400 * 365 * 1e6
            ? `${Math.round(seconds / (86400 * 365)).toLocaleString("es")} años`
            : "más que la edad del universo";
  return (
    <Demo title="cuánto aguanta una contraseña aleatoria">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[12.5px]">
        <label className="flex items-center gap-2">
          Longitud
          <input type="range" min={4} max={32} value={len} onChange={(e) => setLen(Number(e.target.value))} className="w-28 accent-[var(--os-accent)]" />
          <span className="w-5 font-mono">{len}</span>
        </label>
        <select value={charset} onChange={(e) => setCharset(Number(e.target.value))} className="h-8 rounded-lg border border-fg/[0.1] bg-ctp-base px-2 text-[12.5px]">
          <option value={10}>solo dígitos (10)</option>
          <option value={26}>minúsculas (26)</option>
          <option value={62}>letras + dígitos (62)</option>
          <option value={90}>+ símbolos (90)</option>
        </select>
      </div>
      <p className="mt-3 text-[12.5px] text-ctp-subtext1">
        {len} × log₂({charset}) ≈ <B>{bits} bits</B>. Probando 100 mil millones por segundo, adivinarla tomaría en promedio <B>{human}</B>.
      </p>
    </Demo>
  );
}

// ── Capítulos ────────────────────────────────────────────────────────────
export const TOPICS: Topic[] = [
  {
    id: "basicos",
    title: "Cifrar, hashear y codificar",
    summary: "Tres cosas distintas que se confunden mucho",
    icon: "info",
    body: () => (
      <>
        <P>
          Antes de entrar en algoritmos conviene separar tres operaciones que suelen mezclarse. La pregunta clave es: <B>¿se puede volver al original, y quién puede hacerlo?</B>
        </P>
        <Table
          head={["Operación", "¿Reversible?", "¿Necesita llave?", "Para qué sirve", "Ejemplos"]}
          rows={[
            ["Codificar", "Sí, cualquiera", "No", "Representar datos en otro formato (texto, URLs…)", "Base64, hex, URL-encoding"],
            ["Cifrar", "Sí, con la llave", "Sí", "Confidencialidad: que solo quien tenga la llave lo lea", "AES, RSA-OAEP, ChaCha20"],
            ["Hashear", "No", "No (HMAC sí)", "Huella única: integridad, verificar sin guardar el original", "SHA-256, SHA-512, BLAKE3"],
          ]}
        />
        <Base64Demo />
        <Callout tone="warn" title="Error clásico">
          Guardar contraseñas o llaves “en Base64” en un repositorio o un <C>.env</C> no las protege en absoluto: Base64 es solo otra forma de escribir los mismos bytes.
        </Callout>
        <H>Los tres objetivos de la criptografía</H>
        <List
          items={[
            <>
              <B>Confidencialidad</B>: que nadie más pueda leerlo → cifrado.
            </>,
            <>
              <B>Integridad</B>: detectar si algo cambió → hashes, HMAC, cifrado autenticado (GCM).
            </>,
            <>
              <B>Autenticidad</B>: saber quién lo creó → firmas digitales (par de llaves) o HMAC.
            </>,
          ]}
        />
      </>
    ),
  },
  {
    id: "simetrico",
    title: "Cifrado simétrico (AES)",
    summary: "Una sola llave para cifrar y descifrar",
    icon: "bolt",
    tool: { tab: "cifrar", label: "Ir a Cifrar" },
    body: () => (
      <>
        <P>
          En el cifrado <B>simétrico</B> la misma llave sirve para cifrar y para descifrar. Es rapidísimo (los procesadores tienen instrucciones dedicadas para AES) y es lo que protege casi todo: discos, HTTPS una vez establecida la conexión, gestores de contraseñas, backups.
        </P>
        <Flow
          steps={[
            { box: "Texto", sub: "“hola”", arrow: "llave" },
            { box: "AES-256-GCM", tone: "accent", arrow: "" },
            { box: "Cifrado", sub: "bytes ilegibles", tone: "plain", arrow: "misma llave" },
            { box: "Texto", sub: "“hola”" },
          ]}
        />
        <H>AES y el modo GCM</H>
        <P>
          <B>AES</B> (Advanced Encryption Standard, 2001) cifra bloques de 16 bytes con llaves de 128, 192 o 256 bits. Por sí solo cifra un bloque; el <B>modo de operación</B> define cómo encadenar muchos bloques.
        </P>
        <List
          items={[
            <>
              <B>GCM</B> (Galois/Counter Mode) es un modo de <B>cifrado autenticado</B> (AEAD): además de cifrar, añade una <B>etiqueta</B> de 16 bytes. Si alguien altera un solo bit, el descifrado falla en vez de devolver basura.
            </>,
            <>
              Necesita un <B>IV</B> (nonce) de 12 bytes aleatorio por cada mensaje. <B>Nunca</B> se debe repetir un IV con la misma llave: rompe la confidencialidad y permite falsificar mensajes.
            </>,
            <>
              Evita el modo <B>ECB</B>: cifra igual los bloques iguales y deja ver patrones (la famosa “imagen del pingüino cifrada”).
            </>,
          ]}
        />
        <H>De contraseña a llave: PBKDF2 y la sal</H>
        <P>
          Una contraseña humana no es una llave de 256 bits. Una <B>función de derivación</B> (KDF) la convierte. Esta app usa <B>PBKDF2-SHA256 con 600 000 iteraciones</B>, la recomendación actual de OWASP.
        </P>
        <List
          items={[
            <>
              Las <B>iteraciones</B> hacen el cálculo lento a propósito: para ti son milisegundos una vez, para un atacante que prueba millones de contraseñas es un muro.
            </>,
            <>
              La <B>sal</B> (16 bytes aleatorios) hace que la misma contraseña produzca llaves distintas cada vez, e inutiliza las tablas precalculadas (rainbow tables).
            </>,
            <>
              La sal y el IV <B>no son secretos</B>: viajan junto al cifrado. Lo único secreto es la contraseña.
            </>,
          ]}
        />
        <SaltDemo />
        <Callout title="El formato tbx1 de esta app">
          <C>tbx1.&lt;sal&gt;.&lt;iv&gt;.&lt;cifrado+etiqueta&gt;</C> en base64url. Todo lo necesario para descifrar está ahí, excepto la contraseña.
        </Callout>
      </>
    ),
  },
  {
    id: "asimetrico",
    title: "Par de llaves (asimétrico)",
    summary: "Una llave pública que compartes y una privada que guardas",
    icon: "lock",
    tool: { tab: "llaves", label: "Generar un par" },
    body: () => (
      <>
        <P>
          La criptografía <B>asimétrica</B> resuelve el gran problema del cifrado simétrico: ¿cómo comparto la llave con alguien sin que la intercepten? Aquí cada persona tiene <B>dos llaves</B> relacionadas matemáticamente:
        </P>
        <List
          items={[
            <>
              La <B className="text-[#22a55b]">pública</B>: se comparte con todo el mundo (GitHub, servidores, tu web).
            </>,
            <>
              La <B className="text-[#e5484d]">privada</B>: nunca sale de tu equipo. Quien la tenga, <B>es</B> tú.
            </>,
          ]}
        />
        <P>De la privada se puede obtener la pública, pero no al revés: eso es lo que la hace segura. Se usa para dos cosas:</P>
        <H>1. Firmar (autenticidad)</H>
        <Flow
          steps={[
            { box: "Mensaje", arrow: "firma con" },
            { box: "Llave privada", sub: "solo tú", tone: "secret", arrow: "" },
            { box: "Firma", arrow: "verifica con" },
            { box: "Llave pública", sub: "cualquiera", tone: "public" },
          ]}
        />
        <P>
          Así funciona SSH: el servidor tiene tu llave pública en <C>authorized_keys</C>, te envía un reto, lo firmas con tu privada y él verifica. Tu llave privada nunca viaja por la red. También lo usan los commits firmados de Git, JWT (RS256/ES256/EdDSA) y los certificados TLS.
        </P>
        <H>2. Cifrar / acordar una llave (confidencialidad)</H>
        <Flow
          steps={[
            { box: "Mensaje", arrow: "cifra con" },
            { box: "Llave pública", sub: "del destinatario", tone: "public", arrow: "" },
            { box: "Cifrado", arrow: "descifra con" },
            { box: "Llave privada", sub: "solo el destinatario", tone: "secret" },
          ]}
        />
        <P>
          En la práctica casi nunca se cifra el mensaje entero con la llave asimétrica (es lenta). Se usa para <B>acordar</B> o transportar una llave simétrica (AES) y con esa se cifran los datos: es el <B>cifrado híbrido</B> de HTTPS, Signal, WireGuard o <C>age</C>.
        </P>
        <Callout title="Analogía">
          La llave pública es un candado abierto que repartes: cualquiera puede cerrar una caja con él, pero solo tú tienes la llave (privada) que lo abre.
        </Callout>
      </>
    ),
  },
  {
    id: "algoritmos",
    title: "RSA, ECDSA, Ed25519 y X25519",
    summary: "Qué algoritmo elegir y por qué",
    icon: "grid",
    tool: { tab: "llaves", label: "Generar un par" },
    body: () => (
      <>
        <P>Todos son asimétricos, pero se basan en problemas matemáticos distintos y tienen usos diferentes.</P>
        <Table
          head={["Algoritmo", "Base matemática", "Seguridad equivalente", "Llave pública", "Uso típico"]}
          rows={[
            ["RSA 2048", "Factorizar n = p·q", "~112 bits", "256 bytes", "Compatibilidad (mínimo aceptable)"],
            ["RSA 3072", "Factorizar n = p·q", "~128 bits", "384 bytes", "Recomendado si necesitas RSA"],
            ["RSA 4096", "Factorizar n = p·q", "~140 bits", "512 bytes", "Margen extra, más lento"],
            ["ECDSA P-256", "Logaritmo discreto en curva elíptica", "~128 bits", "65 bytes", "JWT ES256, TLS, nube"],
            ["ECDSA P-384", "Logaritmo discreto en curva elíptica", "~192 bits", "97 bytes", "Requisitos gubernamentales"],
            ["Ed25519", "Curva de Edwards (Curve25519)", "~128 bits", "32 bytes", "SSH, firmas modernas"],
            ["X25519", "Curva Montgomery (Curve25519)", "~128 bits", "32 bytes", "Acuerdo de llaves (ECDH)"],
          ]}
        />
        <H>RSA</H>
        <P>
          El clásico (1977). Su seguridad depende de lo difícil que es factorizar un número enorme. Funciona en todas partes, pero sus llaves son grandes y generarlas es lento: por eso aquí RSA 4096 tarda notablemente más. Usa al menos 2048 bits; 3072 si la llave debe durar más allá de 2030.
        </P>
        <H>Curvas elípticas: ECDSA</H>
        <P>
          Las curvas elípticas dan la misma seguridad con llaves mucho más pequeñas: P-256 (~128 bits) equivale a RSA 3072. ECDSA necesita un número aleatorio <B>único y secreto por cada firma</B>; si se repite, se puede calcular la llave privada (así se rompió la firma de la PlayStation 3 en 2010).
        </P>
        <H>Ed25519: la recomendada</H>
        <P>
          Diseñada por Daniel J. Bernstein y colegas (2011). Llaves de 32 bytes, firmas de 64, rapidísima y con firmas <B>deterministas</B>: no depende de un buen generador aleatorio al firmar, así que evita el fallo de ECDSA. Es la opción por defecto para SSH hoy.
        </P>
        <H>X25519: para cifrar, no para firmar</H>
        <P>
          Usa la misma curva, pero para <B>acuerdo de llaves</B> (Diffie-Hellman): dos partes combinan su privada con la pública del otro y obtienen el mismo secreto compartido sin enviarlo nunca. Lo usan TLS 1.3, Signal, WireGuard y <C>age</C>. Por eso no tiene formato OpenSSH: no sirve para autenticarse.
        </P>
        <Callout title="Regla rápida">
          SSH y firmas → <B>Ed25519</B>. Sistema antiguo que no la soporta → <B>RSA 3072</B>. JWT/nube que pide curvas NIST → <B>ECDSA P-256</B>. Cifrar para alguien → <B>X25519</B> + AES.
        </Callout>
        <Callout tone="warn" title="Computación cuántica">
          Un computador cuántico grande rompería RSA y las curvas elípticas (algoritmo de Shor). Por eso existen estándares post-cuánticos (ML-KEM y ML-DSA, NIST 2024) y OpenSSH ya usa por defecto un intercambio de llaves híbrido resistente a ataques cuánticos. AES-256 y SHA-256 se ven mucho menos afectados.
        </Callout>
      </>
    ),
  },
  {
    id: "formatos",
    title: "Formatos: OpenSSH, PEM y JWK",
    summary: "La misma llave escrita de distintas formas",
    icon: "copy",
    tool: { tab: "llaves", label: "Ver los formatos" },
    body: () => (
      <>
        <P>Una llave es solo un conjunto de números. Los formatos son distintas formas de escribirlos según quién los vaya a leer.</P>
        <H>OpenSSH</H>
        <P>
          La pública es una sola línea: <C>tipo base64 comentario</C>, por ejemplo <C>ssh-ed25519 AAAAC3Nza… tu@equipo</C>. Es lo que pegas en GitHub o en <C>~/.ssh/authorized_keys</C>. El comentario no afecta la seguridad: solo te ayuda a identificar la llave.
        </P>
        <P>
          La privada empieza por <C>-----BEGIN OPENSSH PRIVATE KEY-----</C> (formato <C>openssh-key-v1</C>). Es el formato nativo de <C>ssh-keygen</C> para Ed25519.
        </P>
        <H>PEM: SPKI y PKCS#8</H>
        <P>
          PEM es la estructura binaria estándar (DER/ASN.1) codificada en Base64 y envuelta entre líneas <C>-----BEGIN …-----</C>. La entienden OpenSSL, librerías JWT, servidores TLS y lenguajes de programación.
        </P>
        <List
          items={[
            <>
              <C>BEGIN PUBLIC KEY</C> → <B>SPKI</B> (SubjectPublicKeyInfo), el formato estándar de llave pública.
            </>,
            <>
              <C>BEGIN PRIVATE KEY</C> → <B>PKCS#8</B>, el formato estándar de llave privada para cualquier algoritmo. ssh también lo acepta para RSA y ECDSA.
            </>,
          ]}
        />
        <H>JWK</H>
        <P>
          JSON Web Key: la llave en JSON. Se usa con JWT y en los endpoints <C>/.well-known/jwks.json</C> donde los servicios publican sus llaves públicas. Campos: <C>kty</C> (tipo), <C>crv</C> (curva), <C>x</C>/<C>y</C> o <C>n</C>/<C>e</C> (parte pública) y <C>d</C> (parte privada, ¡secreta!).
        </P>
        <H>Huella (fingerprint)</H>
        <P>
          <C>SHA256:…</C> es el hash de la llave pública. Sirve para comprobar de un vistazo que dos llaves son la misma, por ejemplo la que ves en GitHub contra la tuya: <C>ssh-keygen -lf ~/.ssh/id_ed25519.pub</C>.
        </P>
      </>
    ),
  },
  {
    id: "ssh",
    title: "SSH en la práctica",
    summary: "De generar la llave a conectarte",
    icon: "terminal",
    tool: { tab: "llaves", label: "Generar llave SSH" },
    body: () => (
      <>
        <P>Pasos para usar una llave generada aquí (en macOS o Linux):</P>
        <Table
          head={["Paso", "Qué hacer"]}
          rows={[
            ["1. Generar", <>Ed25519 en “Par de llaves”, con tu correo o equipo como comentario.</>],
            [
              "2. Guardar la privada",
              <>
                Descarga <C>id_ed25519</C> a <C>~/.ssh/</C> y ejecuta <C>chmod 600 ~/.ssh/id_ed25519</C> (ssh rechaza llaves con permisos abiertos).
              </>,
            ],
            [
              "3. Ponerle contraseña",
              <>
                <C>ssh-keygen -p -f ~/.ssh/id_ed25519</C>. Así, si te roban el archivo, no sirve sin la frase.
              </>,
            ],
            [
              "4. Instalar la pública",
              <>
                En el servidor: añadir la línea a <C>~/.ssh/authorized_keys</C> (o <C>ssh-copy-id</C>). En GitHub: Settings → SSH keys.
              </>,
            ],
            [
              "5. Conectar",
              <>
                <C>ssh usuario@servidor</C> o <C>ssh -T git@github.com</C> para probar GitHub.
              </>,
            ],
            [
              "6. No repetir la frase",
              <>
                <C>ssh-add --apple-use-keychain ~/.ssh/id_ed25519</C> en macOS (o <C>ssh-add</C> en Linux).
              </>,
            ],
          ]}
        />
        <Callout tone="warn" title="La privada sale sin contraseña">
          Esta app genera la llave privada sin frase de paso para que funcione en cualquier sitio. Ponle una con el paso 3 antes de usarla en serio.
        </Callout>
        <Callout title="Una llave por equipo">
          Usa una llave distinta en cada computador. Si pierdes uno, revocas solo esa llave (la borras de GitHub y de <C>authorized_keys</C>) sin afectar a las demás.
        </Callout>
      </>
    ),
  },
  {
    id: "hash",
    title: "Funciones hash",
    summary: "Huellas digitales de tamaño fijo",
    icon: "command",
    tool: { tab: "hash", label: "Calcular un hash" },
    body: () => (
      <>
        <P>
          Una función hash convierte cualquier entrada (una palabra o un archivo de 4 GB) en un resumen de tamaño fijo: 256 bits en SHA-256. Propiedades de un buen hash criptográfico:
        </P>
        <List
          items={[
            <>
              <B>Determinista</B>: la misma entrada da siempre el mismo resultado.
            </>,
            <>
              <B>De un solo sentido</B>: del hash no se puede volver al original.
            </>,
            <>
              <B>Efecto avalancha</B>: un cambio mínimo cambia aproximadamente la mitad de los bits.
            </>,
            <>
              <B>Resistente a colisiones</B>: es inviable encontrar dos entradas con el mismo hash.
            </>,
          ]}
        />
        <AvalancheDemo />
        <H>Para qué se usa</H>
        <List
          items={[
            <>Verificar descargas: comparar el SHA-256 publicado con el del archivo descargado.</>,
            <>Integridad: Git identifica cada commit por su hash; Docker, las capas de imagen.</>,
            <>Firmas digitales: se firma el hash del documento, no el documento entero.</>,
          ]}
        />
        <H>La familia SHA</H>
        <Table
          head={["Algoritmo", "Tamaño", "Estado"]}
          rows={[
            ["SHA-1", "160 bits", <span key="sha1" className="text-[#e5484d]">Roto: colisión práctica en 2017 (SHAttered). No usar.</span>],
            ["SHA-256", "256 bits", "Estándar actual, el más usado"],
            ["SHA-384", "384 bits", "Variante truncada de SHA-512"],
            ["SHA-512", "512 bits", "Más rápido que SHA-256 en CPUs de 64 bits"],
          ]}
        />
        <Callout tone="warn" title="No guardes contraseñas con SHA-256">
          SHA es rápido a propósito, y eso ayuda al atacante: puede probar miles de millones de contraseñas por segundo. Para guardar contraseñas usa funciones lentas y con sal: <B>Argon2id</B> (la recomendada), <B>bcrypt</B> o <B>scrypt</B>.
        </Callout>
      </>
    ),
  },
  {
    id: "hmac",
    title: "HMAC",
    summary: "Hash + llave secreta = autenticidad",
    icon: "check",
    tool: { tab: "hash", label: "Probar HMAC" },
    body: () => (
      <>
        <P>
          Un hash solo no demuestra quién lo calculó: cualquiera puede recalcularlo. <B>HMAC</B> mezcla el mensaje con una <B>llave secreta compartida</B>; solo quien conoce la llave puede producir (o comprobar) el resultado.
        </P>
        <Flow
          steps={[
            { box: "Mensaje", arrow: "+" },
            { box: "Llave secreta", tone: "secret", arrow: "HMAC-SHA256" },
            { box: "Etiqueta", sub: "32 bytes", tone: "accent" },
          ]}
        />
        <H>Dónde lo encuentras</H>
        <List
          items={[
            <>
              <B>Webhooks</B>: GitHub, Stripe o Slack firman cada envío con HMAC (cabeceras como <C>X-Hub-Signature-256</C>); tu servidor recalcula y compara para saber que el aviso es legítimo.
            </>,
            <>
              <B>JWT HS256/HS512</B>: la firma del token es un HMAC con el secreto del servidor (el “Secreto JWT” de la pestaña Aleatorio).
            </>,
            <>
              <B>Firmas de API</B>: AWS Signature v4 firma cada petición con HMAC.
            </>,
          ]}
        />
        <Callout title="HMAC frente a firma digital">
          HMAC usa una llave <B>compartida</B> (ambos lados pueden firmar). Una firma digital usa un <B>par de llaves</B>: solo el dueño de la privada firma y cualquiera verifica.
        </Callout>
        <Callout tone="warn" title="Compara en tiempo constante">
          Al verificar un HMAC en tu código, usa una comparación de tiempo constante (<C>crypto.timingSafeEqual</C> en Node, <C>hmac.compare_digest</C> en Python), no <C>==</C>.
        </Callout>
      </>
    ),
  },
  {
    id: "aleatorio",
    title: "Aleatoriedad y entropía",
    summary: "El ingrediente secreto de todo lo anterior",
    icon: "sparkle",
    tool: { tab: "aleatorio", label: "Generar secretos" },
    body: () => (
      <>
        <P>
          Llaves, sales, IVs, contraseñas y tokens solo son seguros si son <B>impredecibles</B>. Por eso esta app usa <C>crypto.getRandomValues</C>, un generador criptográficamente seguro (CSPRNG) alimentado por el sistema operativo.
        </P>
        <Callout tone="warn" title="Math.random() no sirve para secretos">
          Es rápido pero predecible: con suficientes salidas se puede reconstruir su estado interno. Úsalo para animaciones, nunca para tokens o contraseñas.
        </Callout>
        <H>Entropía</H>
        <P>
          Mide cuán impredecible es un secreto, en bits. Para una contraseña aleatoria: <C>longitud × log₂(tamaño del alfabeto)</C>. Cada bit extra duplica el trabajo del atacante. 80 bits ya es fuerte para contraseñas; 128 bits es inalcanzable por fuerza bruta.
        </P>
        <EntropyDemo />
        <Callout title="La longitud gana a la complejidad">
          Pasar de 12 a 16 caracteres aporta más que añadir símbolos. Y una contraseña inventada por una persona (“Verano2024!”) tiene mucha menos entropía de la que aparenta: los atacantes prueban primero esos patrones.
        </Callout>
        <H>Tokens, llaves y UUID</H>
        <List
          items={[
            <>
              <B>Token de 32 bytes</B> = 256 bits: perfecto para secretos de API y sesiones.
            </>,
            <>
              <B>Llave AES-256</B>: 32 bytes aleatorios (no una contraseña) en base64, lista para variables como <C>ENCRYPTION_KEY</C>.
            </>,
            <>
              <B>UUID v4</B>: 122 bits aleatorios. Sirve como identificador único, pero no lo uses como secreto o contraseña.
            </>,
          ]}
        />
      </>
    ),
  },
  {
    id: "practicas",
    title: "Buenas prácticas",
    summary: "Los errores que más se repiten",
    icon: "check",
    body: () => (
      <>
        <Table
          head={["Haz", "Evita"]}
          rows={[
            ["Usar librerías y algoritmos estándar (AES-GCM, Ed25519, Argon2id)", "Inventar tu propio cifrado u “ofuscar” datos"],
            ["Guardar secretos en un gestor de secretos o variables de entorno", "Subir .env, llaves o tokens a Git (aunque sea un repo privado)"],
            ["Un IV/nonce nuevo y aleatorio en cada cifrado", "Reutilizar IVs o usar el modo ECB"],
            ["Argon2id, bcrypt o scrypt para contraseñas", "MD5, SHA-1 o SHA-256 “a pelo” para contraseñas"],
            ["Frase de paso en tus llaves SSH y una llave por equipo", "Compartir la misma llave privada entre personas o equipos"],
            ["Rotar llaves y tokens periódicamente y al salir alguien del equipo", "Llaves que viven para siempre"],
            ["Ed25519 o RSA ≥ 3072 para llaves nuevas", "RSA 1024 o DSA"],
            ["Comparar firmas/HMAC en tiempo constante", "Comparar con == o !=="],
          ]}
        />
        <Callout tone="warn" title="Si se filtra un secreto">
          Considéralo comprometido aunque lo borres enseguida (el historial de Git y los bots que escanean repositorios son muy rápidos): <B>revócalo y genera uno nuevo</B>.
        </Callout>
        <Callout title="Esta app">
          Todo se calcula en tu navegador con Web Crypto y nada se envía ni se guarda. Aun así, para secretos de producción genera las llaves en el equipo donde se van a usar.
        </Callout>
      </>
    ),
  },
];

// ── Vista ────────────────────────────────────────────────────────────────
export function LearnTab({ topic, setTopic, onTry }: { topic: TopicId; setTopic: (t: TopicId) => void; onTry: (tab: ToolTab) => void }) {
  const index = TOPICS.findIndex((t) => t.id === topic);
  const current = TOPICS[index] ?? TOPICS[0];
  const prev = TOPICS[index - 1];
  const next = TOPICS[index + 1];

  return (
    <div className="grid gap-6 @3xl:grid-cols-[220px_1fr]">
      {/* Índice */}
      <nav className="@3xl:sticky @3xl:top-14 @3xl:self-start">
        <p className="mb-2 hidden px-2 text-[11px] font-medium tracking-wide text-ctp-overlay1 uppercase @3xl:block">Capítulos</p>
        <div className="flex gap-1 overflow-x-auto pb-1 @3xl:flex-col @3xl:overflow-visible @3xl:pb-0">
          {TOPICS.map((t, i) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTopic(t.id)}
              className={`flex shrink-0 items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-[12.5px] transition-colors ${
                t.id === current.id ? "bg-accent/10 font-medium text-accent" : "text-ctp-subtext1 hover:bg-fg/[0.05]"
              }`}
            >
              <span className={`grid size-5 shrink-0 place-items-center rounded-md text-[10.5px] font-semibold tabular-nums ${t.id === current.id ? "bg-accent text-white" : "bg-fg/[0.06]"}`}>{i + 1}</span>
              <span className="whitespace-nowrap @3xl:whitespace-normal">{t.title}</span>
            </button>
          ))}
        </div>
      </nav>

      {/* Capítulo */}
      <article key={current.id} className="min-w-0 animate-fade">
        <div className="mb-5 flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-accent/10 text-accent">
            <Icon name={current.icon} className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium tracking-wide text-ctp-overlay1 uppercase">
              Capítulo {index + 1} de {TOPICS.length}
            </p>
            <h2 className="text-xl font-semibold tracking-tight">{current.title}</h2>
            <p className="text-[13px] text-ctp-overlay1">{current.summary}</p>
          </div>
          {current.tool && (
            <button
              type="button"
              onClick={() => onTry(current.tool!.tab)}
              className="hidden h-8 shrink-0 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[12.5px] font-medium text-white transition hover:brightness-110 active:scale-95 @md:inline-flex"
            >
              Pruébalo
              <Icon name="chevron" className="size-3.5" strokeWidth={2.2} />
            </button>
          )}
        </div>

        {current.body()}

        <div className="mt-8 flex items-center gap-3 border-t border-[var(--win-line)] pt-4">
          {prev ? (
            <button type="button" onClick={() => setTopic(prev.id)} className="group flex min-w-0 flex-1 items-center gap-2 rounded-xl p-2 text-left transition-colors hover:bg-fg/[0.04]">
              <Icon name="back" className="size-4 shrink-0 text-ctp-overlay1" />
              <span className="min-w-0">
                <span className="block text-[11px] text-ctp-overlay1">Anterior</span>
                <span className="block truncate text-[13px] font-medium">{prev.title}</span>
              </span>
            </button>
          ) : (
            <span className="flex-1" />
          )}
          {current.tool && (
            <button type="button" onClick={() => onTry(current.tool!.tab)} className="h-8 shrink-0 rounded-full bg-fg/[0.06] px-3.5 text-[12.5px] font-medium transition hover:bg-fg/[0.1]">
              {current.tool.label}
            </button>
          )}
          {next ? (
            <button type="button" onClick={() => setTopic(next.id)} className="group flex min-w-0 flex-1 items-center justify-end gap-2 rounded-xl p-2 text-right transition-colors hover:bg-fg/[0.04]">
              <span className="min-w-0">
                <span className="block text-[11px] text-ctp-overlay1">Siguiente</span>
                <span className="block truncate text-[13px] font-medium">{next.title}</span>
              </span>
              <Icon name="chevron" className="size-4 shrink-0 text-ctp-overlay1" />
            </button>
          ) : (
            <span className="flex-1" />
          )}
        </div>
      </article>
    </div>
  );
}

/** Enlace "¿Qué es esto?" que abre el capítulo relacionado. */
export function LearnLink({ topic, children, onLearn }: { topic: TopicId; children: ReactNode; onLearn: (t: TopicId) => void }) {
  return (
    <button type="button" onClick={() => onLearn(topic)} className="inline-flex items-center gap-1.5 text-[12px] font-medium text-accent hover:underline">
      <Icon name="book" className="size-3.5" />
      {children}
    </button>
  );
}

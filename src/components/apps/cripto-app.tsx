"use client";

import { useEffect, useState } from "react";
import { CopyButton, DownloadButton } from "@/components/ui/copy-button";
import { Icon } from "@/components/ui/icons";
import {
  decryptText,
  digestAll,
  encryptText,
  generateKeyPair,
  generatePassword,
  hasWebCrypto,
  HASHES,
  PBKDF2_ITERATIONS,
  randomBytes,
  supportsAlgo,
  toB64,
  toB64Url,
  toHex,
  utf8,
  type HashName,
  type KeyAlgo,
  type KeyPairResult,
  type PasswordOptions,
} from "@/lib/crypto-tools";
import { DiffText, Scramble, useScramble } from "@/components/crypto/anim";
import { EncryptDiagram, EntropyViz, HashDiagram, KeysDiagram } from "@/components/crypto/diagrams";
import { AppTabs, Group } from "./app-ui";
import { LearnLink, LearnTab, type TopicId } from "./cripto-learn";

type Tab = "llaves" | "cifrar" | "hash" | "aleatorio" | "aprender";

export function CriptoApp() {
  const [tab, setTab] = useState<Tab>("llaves");
  const [topic, setTopic] = useState<TopicId>("basicos");
  const [ok] = useState(hasWebCrypto);

  const learn = (t: TopicId) => {
    setTopic(t);
    setTab("aprender");
  };

  return (
    <div>
      <AppTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "llaves", label: "Par de llaves", icon: "lock" },
          { id: "cifrar", label: "Cifrar", icon: "bolt" },
          { id: "hash", label: "Hash", icon: "command" },
          { id: "aleatorio", label: "Aleatorio", icon: "sparkle" },
          { id: "aprender", label: "Aprender", icon: "book" },
        ]}
      />
      <div key={tab} className={`mx-auto animate-fade px-6 py-6 ${tab === "aprender" ? "max-w-5xl" : "max-w-3xl"}`}>
        {!ok ? (
          <Notice tone="warn">
            Web Crypto no está disponible: el navegador solo la permite en contextos seguros (https o localhost). Abre toolbox desde <code className="font-mono">localhost</code>.
          </Notice>
        ) : (
          <>
            {tab === "llaves" && <KeysTab onLearn={learn} />}
            {tab === "cifrar" && <EncryptTab onLearn={learn} />}
            {tab === "hash" && <HashTab onLearn={learn} />}
            {tab === "aleatorio" && <RandomTab onLearn={learn} />}
            {tab === "aprender" && <LearnTab topic={topic} setTopic={setTopic} onTry={(t) => setTab(t)} />}
            <p className="mt-8 flex items-center justify-center gap-1.5 text-center text-[11.5px] text-ctp-overlay1">
              <Icon name="lock" className="size-3.5" />
              Todo se calcula en tu navegador con Web Crypto. Nada se envía ni se guarda.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

// ── Utilidades de interfaz ───────────────────────────────────────────────
function Notice({ tone = "info", children }: { tone?: "info" | "warn"; children: React.ReactNode }) {
  return (
    <div
      className={`flex gap-2.5 rounded-2xl px-4 py-3 text-[12.5px] leading-relaxed ${
        tone === "warn" ? "bg-[#f59e0b]/10 text-ctp-subtext1" : "bg-accent/[0.07] text-ctp-subtext1"
      }`}
    >
      <Icon name={tone === "warn" ? "info" : "lock"} className={`mt-0.5 size-4 shrink-0 ${tone === "warn" ? "text-[#d97706]" : "text-accent"}`} />
      <div>{children}</div>
    </div>
  );
}

function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { id: T; label: string; disabled?: boolean }[] }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-xl bg-fg/[0.05] p-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          disabled={o.disabled}
          onClick={() => onChange(o.id)}
          className={`rounded-lg px-3 py-1 text-[12.5px] font-medium transition-all disabled:opacity-40 ${
            value === o.id ? "bg-ctp-base text-ctp-text shadow-sm" : "text-ctp-overlay1 hover:text-ctp-text"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const primaryBtn =
  "inline-flex h-9 items-center justify-center gap-2 rounded-full bg-accent px-4 text-[13px] font-medium text-white transition hover:brightness-110 active:scale-95 disabled:opacity-60 disabled:active:scale-100";
const inputCls = "w-full rounded-xl border border-fg/[0.1] bg-ctp-base px-3 text-[13px] outline-none transition-colors focus:border-accent";

function Spinner() {
  return <span className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />;
}

function OutputBlock({ label, hint, value, filename, secret, rows = 4 }: { label: string; hint?: string; value: string; filename?: string; secret?: boolean; rows?: number }) {
  const shown = useScramble(value, 900);
  return (
    <div className="border-b border-[var(--win-line)] px-4 py-3 last:border-b-0">
      <div className="mb-2 flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-[13px] font-medium">
            {label}
            {secret && <span className="rounded-full bg-[#e5484d]/10 px-2 py-0.5 text-[10.5px] font-medium text-[#e5484d]">secreta</span>}
          </p>
          {hint && <p className="text-[11.5px] text-ctp-overlay1">{hint}</p>}
        </div>
        <CopyButton text={value} />
        {filename && <DownloadButton text={value} filename={filename} />}
      </div>
      <textarea
        readOnly
        value={shown}
        rows={rows}
        spellCheck={false}
        onFocus={(e) => e.currentTarget.select()}
        className="w-full resize-none rounded-xl bg-fg/[0.04] px-3 py-2 font-mono text-[11.5px] leading-relaxed text-ctp-subtext1 outline-none"
      />
    </div>
  );
}

// ── Par de llaves ────────────────────────────────────────────────────────
type Family = "ed25519" | "rsa" | "ecdsa" | "x25519";
const FAMILIES: { id: Family; name: string; use: string }[] = [
  { id: "ed25519", name: "Ed25519", use: "Firmas y SSH. Moderna, rápida y corta. La recomendada." },
  { id: "rsa", name: "RSA", use: "Máxima compatibilidad: sistemas antiguos, TLS, JWT RS256." },
  { id: "ecdsa", name: "ECDSA", use: "Curvas NIST: JWT ES256, certificados, AWS/GCP KMS." },
  { id: "x25519", name: "X25519", use: "Acuerdo de llaves (ECDH) para cifrar, como en age o Signal." },
];

type LearnProps = { onLearn: (t: TopicId) => void };

function LearnLinks({ links, onLearn }: { links: [TopicId, string][] } & LearnProps) {
  return (
    <div className="mb-4 flex flex-wrap gap-x-4 gap-y-1">
      {links.map(([t, label]) => (
        <LearnLink key={t} topic={t} onLearn={onLearn}>
          {label}
        </LearnLink>
      ))}
    </div>
  );
}

function KeysTab({ onLearn }: LearnProps) {
  const [family, setFamily] = useState<Family>("ed25519");
  const [rsaBits, setRsaBits] = useState<"2048" | "3072" | "4096">("3072");
  const [curve, setCurve] = useState<"p256" | "p384" | "p521">("p256");
  const [comment, setComment] = useState("toolbox");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<KeyPairResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [support, setSupport] = useState<Record<"Ed25519" | "X25519", boolean | null>>({ Ed25519: null, X25519: null });

  useEffect(() => {
    Promise.all([supportsAlgo("Ed25519"), supportsAlgo("X25519")]).then(([ed, x]) => setSupport({ Ed25519: ed, X25519: x }));
  }, []);

  const algo: KeyAlgo = family === "rsa" ? `rsa-${rsaBits}` : family === "ecdsa" ? `ecdsa-${curve}` : family;
  const unsupported = (family === "ed25519" && support.Ed25519 === false) || (family === "x25519" && support.X25519 === false);

  const generate = async () => {
    setBusy(true);
    setError(null);
    try {
      setResult(await generateKeyPair(algo, comment.trim()));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <LearnLinks
        onLearn={onLearn}
        links={[
          ["asimetrico", "¿Qué es un par de llaves?"],
          ["algoritmos", "¿Cuál algoritmo elijo?"],
          ["formatos", "OpenSSH, PEM y JWK"],
          ["ssh", "Usarla en SSH"],
        ]}
      />
      <KeysDiagram phase={busy ? "busy" : result ? "done" : "idle"} algo={FAMILIES.find((f) => f.id === family)?.name ?? family} family={family} />
      <Group title="Algoritmo">
        <div className="grid gap-2 p-3 @md:grid-cols-2">
          {FAMILIES.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setFamily(f.id);
                setResult(null);
              }}
              className={`rounded-xl px-3.5 py-3 text-left ring-1 transition-all ${
                family === f.id ? "bg-accent/[0.07] ring-accent" : "ring-[var(--win-line)] hover:ring-fg/20"
              }`}
            >
              <p className="text-[13.5px] font-semibold">{f.name}</p>
              <p className="mt-0.5 text-[12px] leading-snug text-ctp-overlay1">{f.use}</p>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-[var(--win-line)] px-4 py-3">
          {family === "rsa" && (
            <Segmented
              value={rsaBits}
              onChange={(v) => {
                setRsaBits(v);
                setResult(null);
              }}
              options={[
                { id: "2048", label: "2048 bits" },
                { id: "3072", label: "3072 bits" },
                { id: "4096", label: "4096 bits" },
              ]}
            />
          )}
          {family === "ecdsa" && (
            <Segmented
              value={curve}
              onChange={(v) => {
                setCurve(v);
                setResult(null);
              }}
              options={[
                { id: "p256", label: "P-256" },
                { id: "p384", label: "P-384" },
                { id: "p521", label: "P-521" },
              ]}
            />
          )}
          {family !== "x25519" && (
            <label className="flex min-w-48 flex-1 items-center gap-2 text-[12px] text-ctp-overlay1">
              Comentario
              <input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="tu@equipo" className={`${inputCls} h-8 font-mono text-[12px]`} />
            </label>
          )}
          <button type="button" onClick={generate} disabled={busy || unsupported} className={`${primaryBtn} ml-auto`}>
            {busy ? <Spinner /> : <Icon name="lock" className="size-4" />}
            {busy ? (family === "rsa" ? "Generando (RSA tarda)…" : "Generando…") : "Generar par"}
          </button>
        </div>
      </Group>

      {unsupported && <Notice tone="warn">Tu navegador aún no soporta {family === "ed25519" ? "Ed25519" : "X25519"} en Web Crypto. Usa una versión reciente de Chrome, Edge, Firefox o Safari, o elige otro algoritmo.</Notice>}
      {error && <Notice tone="warn">No se pudo generar: {error}</Notice>}

      {result && (
        <div className="animate-rise">
          <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[12px] text-ctp-overlay1">
            <span className="font-medium text-ctp-text">{FAMILIES.find((f) => f.id === family)?.name}</span>
            {result.fingerprint && <span className="font-mono">{result.fingerprint}</span>}
            <span className="ml-auto">generado en {result.ms} ms</span>
          </div>
          <Group>
            {result.outputs.map((o) => (
              <OutputBlock key={o.id} label={o.label} hint={o.hint} value={o.value} filename={o.filename} secret={o.secret} rows={o.id === "ssh-pub" ? 2 : 4} />
            ))}
          </Group>
          <Notice>
            Las llaves privadas existen solo en esta pestaña: guárdalas ahora (al cambiar de sección se pierden). Para SSH: <code className="font-mono">chmod 600 ~/.ssh/{algo === "ed25519" ? "id_ed25519" : algo.startsWith("rsa") ? "id_rsa" : "id_ecdsa"}</code>
            {algo === "ed25519" || algo.startsWith("rsa") || algo.startsWith("ecdsa") ? " y añade la pública a authorized_keys o a tu cuenta de GitHub/GitLab." : "."}
          </Notice>
        </div>
      )}
    </>
  );
}

// ── Cifrar / descifrar ───────────────────────────────────────────────────
function EncryptTab({ onLearn }: LearnProps) {
  const [mode, setMode] = useState<"cifrar" | "descifrar">("cifrar");
  const [input, setInput] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [output, setOutput] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    if (!input || !password) return setError(mode === "cifrar" ? "Escribe el texto y una contraseña" : "Pega el texto cifrado y la contraseña");
    setBusy(true);
    setError(null);
    setOutput(null);
    try {
      setOutput(mode === "cifrar" ? await encryptText(input, password) : await decryptText(input, password));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <LearnLinks
        onLearn={onLearn}
        links={[
          ["simetrico", "¿Cómo funciona AES-GCM?"],
          ["basicos", "Cifrar vs. codificar"],
        ]}
      />
      <EncryptDiagram mode={mode} input={input} hasPassword={!!password} output={output} busy={busy} />
      <div className="mb-4 flex items-center justify-between gap-3">
        <Segmented
          value={mode}
          onChange={(m) => {
            setMode(m);
            setOutput(null);
            setError(null);
            setInput("");
          }}
          options={[
            { id: "cifrar", label: "Cifrar" },
            { id: "descifrar", label: "Descifrar" },
          ]}
        />
        <span className="text-[11.5px] text-ctp-overlay1">AES-256-GCM · PBKDF2-SHA256 · {PBKDF2_ITERATIONS.toLocaleString("es")} iteraciones</span>
      </div>

      <Group>
        <div className="space-y-3 p-4">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            rows={6}
            spellCheck={false}
            placeholder={mode === "cifrar" ? "Texto a cifrar (contraseñas, notas, .env…)" : "Pega aquí el texto cifrado (tbx1.…)"}
            className={`${inputCls} resize-y py-2.5 ${mode === "descifrar" ? "font-mono text-[12px]" : ""}`}
          />
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-52 flex-1">
              <input
                type={show ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && run()}
                placeholder="Contraseña"
                autoComplete="new-password"
                className={`${inputCls} h-9 pr-16`}
              />
              <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md px-2 py-0.5 text-[11px] text-ctp-overlay1 hover:text-ctp-text">
                {show ? "Ocultar" : "Ver"}
              </button>
            </div>
            <button type="button" onClick={run} disabled={busy} className={primaryBtn}>
              {busy ? <Spinner /> : <Icon name={mode === "cifrar" ? "lock" : "check"} className="size-4" />}
              {mode === "cifrar" ? "Cifrar" : "Descifrar"}
            </button>
          </div>
        </div>
      </Group>

      {error && <Notice tone="warn">{error}</Notice>}
      {output !== null && (
        <div className="animate-rise">
          <Group title={mode === "cifrar" ? "Texto cifrado" : "Texto original"}>
            <OutputBlock
              label={mode === "cifrar" ? "Listo para compartir" : "Descifrado"}
              hint={mode === "cifrar" ? "Solo se puede descifrar con la misma contraseña (aquí, en la pestaña Descifrar)" : undefined}
              value={output}
              filename={mode === "cifrar" ? "cifrado.txt" : undefined}
              rows={5}
            />
          </Group>
        </div>
      )}
      <Notice>
        Cada cifrado usa una sal y un IV aleatorios, así que el mismo texto da un resultado distinto cada vez. GCM detecta cualquier alteración: si alguien cambia un carácter, el descifrado falla.
      </Notice>
    </>
  );
}

// ── Hash ─────────────────────────────────────────────────────────────────
function HashTab({ onLearn }: LearnProps) {
  const [source, setSource] = useState<"texto" | "archivo">("texto");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [hmac, setHmac] = useState(false);
  const [secret, setSecret] = useState("");
  const [format, setFormat] = useState<"hex" | "base64">("hex");
  const [digests, setDigests] = useState<Record<HashName, Uint8Array> | null>(null);
  const [dragging, setDragging] = useState(false);

  // Recalcula en vivo (los archivos se leen una vez)
  useEffect(() => {
    let alive = true;
    (async () => {
      const data = source === "texto" ? utf8(text) : file ? new Uint8Array(await file.arrayBuffer()) : null;
      // Web Crypto no acepta llaves HMAC vacías: se espera a que escribas una
      if (!data || (hmac && !secret)) return alive && setDigests(null);
      const d = await digestAll(data, hmac ? secret : undefined);
      if (alive) setDigests(d);
    })().catch(() => alive && setDigests(null));
    return () => {
      alive = false;
    };
  }, [source, text, file, hmac, secret]);

  const fmt = (b: Uint8Array) => (format === "hex" ? toHex(b) : toB64(b));

  return (
    <>
      <LearnLinks
        onLearn={onLearn}
        links={[
          ["hash", "¿Qué es un hash?"],
          ["hmac", "¿Y un HMAC?"],
        ]}
      />
      <HashDiagram
        source={source}
        size={source === "texto" ? (text ? utf8(text).length : null) : (file?.size ?? null)}
        hex={digests ? toHex(digests["SHA-256"]) : null}
        hmac={hmac}
        bytes={digests?.["SHA-256"] ?? null}
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented
          value={source}
          onChange={setSource}
          options={[
            { id: "texto", label: "Texto" },
            { id: "archivo", label: "Archivo" },
          ]}
        />
        <label className="flex items-center gap-2 text-[12.5px]">
          <input type="checkbox" checked={hmac} onChange={(e) => setHmac(e.target.checked)} className="size-4 accent-[var(--os-accent)]" />
          HMAC (con llave secreta)
        </label>
        <div className="ml-auto">
          <Segmented
            value={format}
            onChange={setFormat}
            options={[
              { id: "hex", label: "hex" },
              { id: "base64", label: "base64" },
            ]}
          />
        </div>
      </div>

      <Group>
        <div className="space-y-3 p-4">
          {source === "texto" ? (
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} spellCheck={false} placeholder="Escribe o pega el texto…" className={`${inputCls} resize-y py-2.5`} />
          ) : (
            <label
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDragging(false);
                if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]);
              }}
              className={`flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed px-4 py-7 text-center transition-colors ${
                dragging ? "border-accent bg-accent/[0.05]" : "border-fg/[0.1] hover:border-accent/50"
              }`}
            >
              <Icon name="download" className="size-6 rotate-180 text-ctp-overlay1" />
              <p className="mt-2 text-[13px] font-medium">{file ? file.name : "Suelta un archivo o haz click para elegirlo"}</p>
              <p className="text-[11.5px] text-ctp-overlay1">{file ? `${(file.size / 1024).toLocaleString("es", { maximumFractionDigits: 1 })} KB · compara el checksum con el publicado` : "Para verificar descargas (checksums)"}</p>
              <input type="file" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </label>
          )}
          {hmac && (
            <input
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              placeholder="Llave secreta del HMAC (obligatoria)"
              className={`${inputCls} h-9 font-mono text-[12px]`}
            />
          )}
        </div>
      </Group>

      {digests && (
        <Group title={hmac ? "HMAC" : "Resúmenes"}>
          {HASHES.map((h) => (
            <div key={h} className="flex items-center gap-3 border-b border-[var(--win-line)] px-4 py-2.5 last:border-b-0">
              <span className="w-20 shrink-0 text-[12px] font-medium">
                {hmac ? "HMAC-" : ""}
                {h}
                {h === "SHA-1" && <span className="block text-[10.5px] font-normal text-ctp-overlay1">obsoleto</span>}
              </span>
              <code className="min-w-0 flex-1 font-mono text-[11.5px] break-all text-ctp-subtext1 select-all"><DiffText key={`${format}-${hmac}`} value={fmt(digests[h])} />
              </code>
              <CopyButton text={fmt(digests[h])} label="" />
            </div>
          ))}
        </Group>
      )}
    </>
  );
}

// ── Aleatorio ────────────────────────────────────────────────────────────
function strength(bits: number) {
  if (bits < 50) return { label: "Débil", color: "#e5484d", pct: 25 };
  if (bits < 80) return { label: "Aceptable", color: "#d99a06", pct: 50 };
  if (bits < 110) return { label: "Fuerte", color: "#22a55b", pct: 78 };
  return { label: "Muy fuerte", color: "#22a55b", pct: 100 };
}

const GENERATORS: { id: string; label: string; hint: string; make: () => string }[] = [
  { id: "hex", label: "Token hex", hint: "32 bytes · secretos de API, sesiones", make: () => toHex(randomBytes(32)) },
  { id: "b64url", label: "Token base64url", hint: "32 bytes · seguro en URLs y cabeceras", make: () => toB64Url(randomBytes(32)) },
  { id: "aes", label: "Llave AES-256", hint: "256 bits en base64 · p. ej. ENCRYPTION_KEY", make: () => toB64(randomBytes(32)) },
  { id: "jwt", label: "Secreto JWT (HS512)", hint: "64 bytes en base64url", make: () => toB64Url(randomBytes(64)) },
  { id: "uuid", label: "UUID v4", hint: "Identificador único aleatorio", make: () => crypto.randomUUID() },
];

function RandomTab({ onLearn }: LearnProps) {
  const [opts, setOpts] = useState<PasswordOptions>({ length: 24, lower: true, upper: true, digits: true, symbols: true, noAmbiguous: true });
  const [pwd, setPwd] = useState(() => generatePassword(opts));
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(GENERATORS.map((g) => [g.id, g.make()])));

  const update = (patch: Partial<PasswordOptions>) => {
    const next = { ...opts, ...patch };
    setOpts(next);
    setPwd(generatePassword(next));
  };
  const s = strength(pwd.entropy);

  return (
    <>
      <LearnLinks
        onLearn={onLearn}
        links={[
          ["aleatorio", "Entropía y aleatoriedad"],
          ["practicas", "Buenas prácticas"],
        ]}
      />
      <EntropyViz bits={pwd.entropy} color={s.color} label={s.label} />
      <Group title="Contraseña">
        <div className="p-4">
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 rounded-xl bg-fg/[0.04] px-3.5 py-3 font-mono text-[15px] break-all select-all">{pwd.value ? <Scramble text={pwd.value} /> : "—"}</code>
            <button type="button" aria-label="Generar otra" title="Generar otra" onClick={() => setPwd(generatePassword(opts))} className="grid size-9 place-items-center rounded-full bg-fg/[0.06] transition hover:bg-fg/[0.1] active:rotate-180">
              <Icon name="reset" className="size-4" />
            </button>
            <CopyButton text={pwd.value} label="" className="size-9 justify-center !rounded-full bg-fg/[0.06]" />
          </div>
          <div className="mt-3 flex items-center gap-3">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-fg/[0.06]">
              <span className="block h-full rounded-full transition-all duration-300" style={{ width: `${s.pct}%`, background: s.color }} />
            </div>
            <span className="text-[11.5px] text-ctp-overlay1">
              <b style={{ color: s.color }}>{s.label}</b> · ~{pwd.entropy} bits de entropía
            </span>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2.5 text-[12.5px]">
            <label className="flex items-center gap-2">
              Longitud
              <input type="range" min={8} max={64} value={opts.length} onChange={(e) => update({ length: Number(e.target.value) })} className="w-32 accent-[var(--os-accent)]" />
              <span className="w-6 font-mono tabular-nums">{opts.length}</span>
            </label>
            {(
              [
                ["lower", "a-z"],
                ["upper", "A-Z"],
                ["digits", "0-9"],
                ["symbols", "!@#"],
                ["noAmbiguous", "Sin ambiguos (l, 1, O, 0)"],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="flex items-center gap-1.5">
                <input type="checkbox" checked={opts[k]} onChange={(e) => update({ [k]: e.target.checked })} className="size-4 accent-[var(--os-accent)]" />
                {label}
              </label>
            ))}
          </div>
        </div>
      </Group>

      <Group title="Tokens y llaves">
        {GENERATORS.map((g) => (
          <div key={g.id} className="flex items-center gap-3 border-b border-[var(--win-line)] px-4 py-2.5 last:border-b-0">
            <div className="w-40 shrink-0">
              <p className="text-[12.5px] font-medium">{g.label}</p>
              <p className="text-[10.5px] leading-tight text-ctp-overlay1">{g.hint}</p>
            </div>
            <code className="min-w-0 flex-1 font-mono text-[11.5px] break-all text-ctp-subtext1 select-all">
              <Scramble text={values[g.id]} />
            </code>
            <button
              type="button"
              aria-label={`Generar otro ${g.label}`}
              onClick={() => setValues((v) => ({ ...v, [g.id]: g.make() }))}
              className="grid size-7 shrink-0 place-items-center rounded-md text-ctp-overlay1 transition hover:bg-fg/[0.06] hover:text-ctp-text"
            >
              <Icon name="reset" className="size-3.5" />
            </button>
            <CopyButton text={values[g.id]} label="" />
          </div>
        ))}
      </Group>
    </>
  );
}

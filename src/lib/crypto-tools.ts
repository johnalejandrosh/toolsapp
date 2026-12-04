/**
 * Herramientas criptográficas 100 % en el navegador (Web Crypto API).
 * Nada sale de la máquina: ni textos, ni contraseñas, ni llaves.
 */

const enc = new TextEncoder();
const dec = new TextDecoder();

// ── Codificaciones ───────────────────────────────────────────────────────
export function toB64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromB64(b64: string): Uint8Array {
  const bin = atob(b64.replace(/-/g, "+").replace(/_/g, "/").replace(/\s+/g, ""));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
export const toB64Url = (bytes: Uint8Array) => toB64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

function pem(label: string, bytes: Uint8Array, width = 64) {
  const body = toB64(bytes).replace(new RegExp(`(.{${width}})`, "g"), "$1\n").trimEnd();
  return `-----BEGIN ${label}-----\n${body}\n-----END ${label}-----\n`;
}

function concat(...parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export const randomBytes = (n: number) => crypto.getRandomValues(new Uint8Array(n));

export function hasWebCrypto() {
  return typeof crypto !== "undefined" && Boolean(crypto.subtle);
}

// ── Formato de cable de SSH ──────────────────────────────────────────────
const u32 = (n: number) => new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const sshString = (data: Uint8Array | string) => {
  const bytes = typeof data === "string" ? enc.encode(data) : data;
  return concat(u32(bytes.length), bytes);
};
/** Entero en formato mpint de SSH (sin ceros sobrantes, con 0x00 si el bit alto está activo). */
function sshMpint(bytes: Uint8Array) {
  let i = 0;
  while (i < bytes.length - 1 && bytes[i] === 0) i++;
  let v = bytes.subarray(i);
  if (v[0] & 0x80) v = concat(new Uint8Array([0]), v);
  return sshString(v);
}

async function sshFingerprint(blob: Uint8Array) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", blob as BufferSource));
  return `SHA256:${toB64(digest).replace(/=+$/, "")}`;
}

/** Llave privada Ed25519 en formato OpenSSH (openssh-key-v1, sin cifrar). */
function opensshEd25519Private(seed: Uint8Array, pub: Uint8Array, comment: string) {
  const pubBlob = concat(sshString("ssh-ed25519"), sshString(pub));
  const check = randomBytes(4);
  let priv = concat(check, check, sshString("ssh-ed25519"), sshString(pub), sshString(concat(seed, pub)), sshString(comment));
  const pad: number[] = [];
  for (let i = 1; (priv.length + pad.length) % 8 !== 0; i++) pad.push(i);
  priv = concat(priv, new Uint8Array(pad));
  const body = concat(enc.encode("openssh-key-v1\0"), sshString("none"), sshString("none"), sshString(""), u32(1), sshString(pubBlob), sshString(priv));
  return pem("OPENSSH PRIVATE KEY", body, 70);
}

// ── Pares de llaves ──────────────────────────────────────────────────────
export type KeyAlgo = "ed25519" | "rsa-2048" | "rsa-3072" | "rsa-4096" | "ecdsa-p256" | "ecdsa-p384" | "ecdsa-p521" | "x25519";

export type KeyOutput = { id: string; label: string; hint: string; value: string; filename: string; secret: boolean };
export type KeyPairResult = { algo: KeyAlgo; fingerprint: string | null; outputs: KeyOutput[]; ms: number };

const CURVES = { "ecdsa-p256": ["P-256", "nistp256"], "ecdsa-p384": ["P-384", "nistp384"], "ecdsa-p521": ["P-521", "nistp521"] } as const;

export async function generateKeyPair(algo: KeyAlgo, comment = "toolbox"): Promise<KeyPairResult> {
  const t0 = performance.now();
  let params: RsaHashedKeyGenParams | EcKeyGenParams | Algorithm;
  let usages: KeyUsage[];
  if (algo.startsWith("rsa-")) {
    params = { name: "RSASSA-PKCS1-v1_5", modulusLength: Number(algo.slice(4)), publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" };
    usages = ["sign", "verify"];
  } else if (algo.startsWith("ecdsa-")) {
    params = { name: "ECDSA", namedCurve: CURVES[algo as keyof typeof CURVES][0] };
    usages = ["sign", "verify"];
  } else if (algo === "ed25519") {
    params = { name: "Ed25519" };
    usages = ["sign", "verify"];
  } else {
    params = { name: "X25519" };
    usages = ["deriveBits"];
  }

  const pair = (await crypto.subtle.generateKey(params, true, usages)) as CryptoKeyPair;
  const [spki, pkcs8, jwkPub, jwkPriv] = await Promise.all([
    crypto.subtle.exportKey("spki", pair.publicKey).then((b) => new Uint8Array(b)),
    crypto.subtle.exportKey("pkcs8", pair.privateKey).then((b) => new Uint8Array(b)),
    crypto.subtle.exportKey("jwk", pair.publicKey),
    crypto.subtle.exportKey("jwk", pair.privateKey),
  ]);

  const base = algo === "ed25519" ? "id_ed25519" : algo.startsWith("rsa-") ? "id_rsa" : algo.startsWith("ecdsa-") ? "id_ecdsa" : "x25519";
  const outputs: KeyOutput[] = [];
  let fingerprint: string | null = null;

  // Formato OpenSSH (no aplica a X25519, que es para acuerdo de llaves)
  let sshBlob: Uint8Array | null = null;
  if (algo === "ed25519") {
    const pub = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
    sshBlob = concat(sshString("ssh-ed25519"), sshString(pub));
    outputs.push({
      id: "ssh-priv",
      label: "Privada · OpenSSH",
      hint: `Guárdala como ~/.ssh/${base} y ejecuta chmod 600`,
      value: opensshEd25519Private(pkcs8.slice(-32), pub, comment),
      filename: base,
      secret: true,
    });
  } else if (algo.startsWith("rsa-")) {
    sshBlob = concat(sshString("ssh-rsa"), sshMpint(fromB64(jwkPub.e!)), sshMpint(fromB64(jwkPub.n!)));
  } else if (algo.startsWith("ecdsa-")) {
    const [, ssh] = CURVES[algo as keyof typeof CURVES];
    const point = concat(new Uint8Array([4]), fromB64(jwkPub.x!), fromB64(jwkPub.y!));
    sshBlob = concat(sshString(`ecdsa-sha2-${ssh}`), sshString(ssh), sshString(point));
  }
  if (sshBlob) {
    const type = dec.decode(sshBlob.subarray(4, 4 + new DataView(sshBlob.buffer).getUint32(0)));
    fingerprint = await sshFingerprint(sshBlob);
    outputs.unshift({
      id: "ssh-pub",
      label: "Pública · OpenSSH",
      hint: "Para ~/.ssh/authorized_keys, GitHub, GitLab…",
      value: `${type} ${toB64(sshBlob)} ${comment}`.trim() + "\n",
      filename: `${base}.pub`,
      secret: false,
    });
  }

  outputs.push(
    { id: "pem-pub", label: "Pública · PEM (SPKI)", hint: "Formato estándar para OpenSSL, JWT, TLS…", value: pem("PUBLIC KEY", spki), filename: `${base}.pub.pem`, secret: false },
    {
      id: "pem-priv",
      label: "Privada · PEM (PKCS#8)",
      hint: algo.startsWith("rsa-") || algo.startsWith("ecdsa-") ? "También la acepta ssh (chmod 600)" : "Formato estándar para OpenSSL y librerías",
      value: pem("PRIVATE KEY", pkcs8),
      filename: `${base}.pem`,
      secret: true,
    },
    { id: "jwk-pub", label: "Pública · JWK", hint: "JSON Web Key (JOSE, JWKS)", value: JSON.stringify(jwkPub, null, 2) + "\n", filename: `${base}.pub.jwk.json`, secret: false },
    { id: "jwk-priv", label: "Privada · JWK", hint: "JSON Web Key con la parte privada", value: JSON.stringify(jwkPriv, null, 2) + "\n", filename: `${base}.jwk.json`, secret: true },
  );

  return { algo, fingerprint, outputs, ms: Math.round(performance.now() - t0) };
}

/** ¿El navegador soporta este algoritmo? (Ed25519/X25519 son recientes en Web Crypto) */
export async function supportsAlgo(name: "Ed25519" | "X25519"): Promise<boolean> {
  try {
    await crypto.subtle.generateKey({ name }, false, name === "Ed25519" ? ["sign", "verify"] : ["deriveBits"]);
    return true;
  } catch {
    return false;
  }
}

// ── Cifrado simétrico con contraseña ─────────────────────────────────────
export const PBKDF2_ITERATIONS = 600_000;
const PREFIX = "tbx1";

async function deriveAesKey(password: string, salt: Uint8Array, iterations: number) {
  const base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

/** AES-256-GCM con llave derivada por PBKDF2-SHA256. Formato: tbx1.<sal>.<iv>.<cifrado> (base64url). */
export async function encryptText(plain: string, password: string): Promise<string> {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = await deriveAesKey(password, salt, PBKDF2_ITERATIONS);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, enc.encode(plain)));
  return [PREFIX, toB64Url(salt), toB64Url(iv), toB64Url(ct)].join(".");
}

export async function decryptText(token: string, password: string): Promise<string> {
  const parts = token.trim().split(".");
  if (parts.length !== 4 || parts[0] !== PREFIX) throw new Error("No es un texto cifrado con esta app (debe empezar por tbx1.)");
  const [, salt, iv, ct] = parts.map((p, i) => (i === 0 ? new Uint8Array() : fromB64(p)));
  const key = await deriveAesKey(password, salt, PBKDF2_ITERATIONS);
  try {
    return dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, ct as BufferSource));
  } catch {
    throw new Error("Contraseña incorrecta o texto alterado");
  }
}

// ── Hashes y HMAC ────────────────────────────────────────────────────────
export const HASHES = ["SHA-1", "SHA-256", "SHA-384", "SHA-512"] as const;
export type HashName = (typeof HASHES)[number];

export async function digestAll(data: Uint8Array, hmacKey?: string): Promise<Record<HashName, Uint8Array>> {
  const entries = await Promise.all(
    HASHES.map(async (h) => {
      if (hmacKey !== undefined) {
        const key = await crypto.subtle.importKey("raw", enc.encode(hmacKey), { name: "HMAC", hash: h }, false, ["sign"]);
        return [h, new Uint8Array(await crypto.subtle.sign("HMAC", key, data as BufferSource))] as const;
      }
      return [h, new Uint8Array(await crypto.subtle.digest(h, data as BufferSource))] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<HashName, Uint8Array>;
}

export const utf8 = (s: string) => enc.encode(s);

// ── Aleatorio ────────────────────────────────────────────────────────────
/** Entero uniforme en [0, max) sin sesgo (muestreo con rechazo). */
function randomInt(max: number) {
  const limit = Math.floor(0x1_0000_0000 / max) * max;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % max;
}

export type PasswordOptions = { length: number; lower: boolean; upper: boolean; digits: boolean; symbols: boolean; noAmbiguous: boolean };

const SETS = { lower: "abcdefghijklmnopqrstuvwxyz", upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ", digits: "0123456789", symbols: "!@#$%^&*()-_=+[]{};:,.?/~" };
const AMBIGUOUS = /[Il1O0o|`'"]/g;

export function generatePassword(o: PasswordOptions): { value: string; entropy: number } {
  const groups = (["lower", "upper", "digits", "symbols"] as const).filter((k) => o[k]).map((k) => (o.noAmbiguous ? SETS[k].replace(AMBIGUOUS, "") : SETS[k]));
  if (!groups.length) return { value: "", entropy: 0 };
  const all = groups.join("");
  // Garantiza al menos un carácter de cada grupo elegido y mezcla (Fisher-Yates)
  const chars = groups.map((g) => g[randomInt(g.length)]);
  while (chars.length < o.length) chars.push(all[randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return { value: chars.slice(0, o.length).join(""), entropy: Math.round(o.length * Math.log2(all.length)) };
}

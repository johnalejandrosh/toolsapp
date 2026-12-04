import type { NextRequest } from "next/server";

/**
 * ¿Se puede mostrar esta URL dentro de un iframe?
 * Revisa las cabeceras que usan los sitios para prohibirlo (X-Frame-Options y
 * CSP frame-ancestors). El navegador no deja leerlas desde el cliente, por eso se
 * hace aquí. Es orientativo: un sitio con login puede responder distinto sin sesión.
 *
 *   GET /api/embed-check?url=https://…&origin=http://localhost:3000
 *   → { embeddable: true | false | null, reason?: string }
 */
export type EmbedCheck = { embeddable: boolean | null; reason?: string };

const TIMEOUT_MS = 6000;

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const raw = params.get("url") ?? "";
  const origin = params.get("origin") || request.nextUrl.origin;

  let target: URL;
  try {
    target = new URL(raw);
    if (!/^https?:$/.test(target.protocol)) throw new Error();
  } catch {
    return Response.json({ embeddable: null, reason: "URL inválida" } satisfies EmbedCheck, { status: 400 });
  }

  let res: Response;
  try {
    res = await fetch(target, {
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "user-agent": "Mozilla/5.0 (toolbox embed-check)", accept: "text/html,*/*" },
      cache: "no-store",
    });
    // Solo interesan las cabeceras
    res.body?.cancel().catch(() => {});
  } catch {
    return Response.json({ embeddable: null, reason: "No se pudo contactar el sitio" } satisfies EmbedCheck);
  }

  const finalUrl = new URL(res.url || target.toString());
  return Response.json(evaluate(res.headers, finalUrl, origin) satisfies EmbedCheck);
}

function evaluate(headers: Headers, page: URL, embedderOrigin: string): EmbedCheck {
  // CSP frame-ancestors manda sobre X-Frame-Options
  const csp = headers.get("content-security-policy");
  const ancestors = csp
    ?.split(/[;,]/)
    .map((d) => d.trim())
    .find((d) => d.toLowerCase().startsWith("frame-ancestors"));
  if (ancestors) {
    const sources = ancestors.split(/\s+/).slice(1);
    if (sources.includes("'none'") || sources.length === 0) return { embeddable: false, reason: "El sitio prohíbe mostrarse dentro de otras páginas (CSP frame-ancestors 'none')" };
    if (sources.some((s) => matchesSource(s, embedderOrigin, page))) return { embeddable: true };
    return { embeddable: false, reason: "El sitio solo permite embeberse en sus propios dominios (CSP frame-ancestors)" };
  }

  const xfo = headers.get("x-frame-options")?.toLowerCase().trim();
  if (xfo === "deny") return { embeddable: false, reason: "El sitio prohíbe mostrarse dentro de otras páginas (X-Frame-Options: DENY)" };
  if (xfo === "sameorigin") {
    return new URL(embedderOrigin).origin === page.origin
      ? { embeddable: true }
      : { embeddable: false, reason: "El sitio solo permite mostrarse dentro de sí mismo (X-Frame-Options: SAMEORIGIN)" };
  }
  return { embeddable: true };
}

/** Coincidencia simplificada de una fuente CSP con el origen que embebe. */
function matchesSource(source: string, embedderOrigin: string, page: URL): boolean {
  const s = source.replace(/^'|'$/g, "").toLowerCase();
  const embedder = new URL(embedderOrigin);
  if (s === "*") return true;
  if (s === "self") return embedder.origin === page.origin;
  if (s === "https:" || s === "http:") return embedder.protocol === s;
  const m = s.match(/^(?:(https?):\/\/)?(\*\.)?([^/:]+)(?::(\d+|\*))?/);
  if (!m) return false;
  const [, scheme, wildcard, host, port] = m;
  if (scheme && `${scheme}:` !== embedder.protocol) return false;
  const hostOk = wildcard ? embedder.hostname.endsWith(`.${host}`) : embedder.hostname === host;
  const portOk = !port || port === "*" || port === (embedder.port || (embedder.protocol === "https:" ? "443" : "80"));
  return hostOk && portOk;
}

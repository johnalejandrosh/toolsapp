import type { IconName } from "@/components/ui/icons";

/**
 * Modelo analítico del laboratorio: dado un diseño (plantilla + decisiones)
 * y unas condiciones (tráfico, fallas), estima carga, latencia, errores y costo.
 * Es deliberadamente simple: colas M/M/1 aproximadas y reglas claras.
 */

export type SvcDef = { id: string; label: string; icon: IconName; color: string; base: number; cap: number; x: number; y: number; cacheable?: boolean; critical?: boolean };
export type Hop = { from: string; to: string; async?: boolean; optional?: boolean };
export type Journey = { id: string; label: string; share: number; hops: Hop[] };
export type Template = { id: string; label: string; svcs: SvcDef[]; journeys: Journey[]; broker: { x: number; y: number } };

export type Design = { gateway: boolean; broker: boolean; breaker: boolean; cache: boolean; replicas: Record<string, number> };
export type Chaos = { traffic: number; down: string[]; slow: string[] };

export type SvcOut = { id: string; load: number; util: number; latency: number; err: number; failing: boolean; blocked: boolean };
export type JourneyOut = { id: string; label: string; share: number; latency: number; ok: number; degraded: number };
export type Result = { svcs: Record<string, SvcOut>; journeys: JourneyOut[]; rps: number; p95: number; avg: number; errorRate: number; degradedRate: number; queued: boolean; cost: number; replicas: number; tips: Tip[]; scores: { perf: number; resil: number; scale: number; cost: number } };
export type Tip = { tone: "bad" | "warn" | "good" | "info"; text: string };

const C1 = 360;
const C2 = 560;
const C3 = 730;
const R = [50, 135, 220, 305];

export const TEMPLATES: Template[] = [
  {
    id: "tienda",
    label: "Tienda en línea",
    broker: { x: C2, y: R[3] },
    svcs: [
      { id: "usuarios", label: "Usuarios", icon: "user", color: "#0ea5e9", base: 20, cap: 120, x: C1, y: R[0] },
      { id: "catalogo", label: "Catálogo", icon: "package", color: "#8b5cf6", base: 30, cap: 330, x: C1, y: R[1], cacheable: true },
      { id: "carrito", label: "Carrito", icon: "cart", color: "#10b981", base: 15, cap: 220, x: C1, y: R[2] },
      { id: "pedidos", label: "Pedidos", icon: "file", color: "#14b8a6", base: 40, cap: 110, x: C1, y: R[3] },
      { id: "inventario", label: "Inventario", icon: "layers", color: "#64748b", base: 25, cap: 150, x: C2, y: R[1] },
      { id: "pagos", label: "Pagos", icon: "card", color: "#f59e0b", base: 120, cap: 100, x: C2, y: R[2], critical: true },
      { id: "notif", label: "Notificaciones", icon: "bell", color: "#ec4899", base: 60, cap: 120, x: C3, y: R[3] },
    ],
    journeys: [
      { id: "ver", label: "Ver productos", share: 0.5, hops: [{ from: "gw", to: "catalogo" }] },
      { id: "login", label: "Iniciar sesión", share: 0.12, hops: [{ from: "gw", to: "usuarios" }] },
      { id: "carrito", label: "Usar el carrito", share: 0.18, hops: [{ from: "gw", to: "carrito" }, { from: "carrito", to: "catalogo" }] },
      {
        id: "comprar",
        label: "Comprar",
        share: 0.2,
        hops: [
          { from: "gw", to: "pedidos" },
          { from: "pedidos", to: "carrito" },
          { from: "pedidos", to: "inventario" },
          { from: "pedidos", to: "pagos" },
          { from: "pedidos", to: "notif", async: true, optional: true },
        ],
      },
    ],
  },
  {
    id: "delivery",
    label: "App de delivery",
    broker: { x: C2, y: R[2] },
    svcs: [
      { id: "usuarios", label: "Usuarios", icon: "user", color: "#0ea5e9", base: 20, cap: 120, x: C1, y: R[0] },
      { id: "restaurantes", label: "Restaurantes", icon: "building", color: "#8b5cf6", base: 35, cap: 330, x: C1, y: R[1], cacheable: true },
      { id: "pedidos", label: "Pedidos", icon: "cart", color: "#14b8a6", base: 40, cap: 110, x: C1, y: R[2] },
      { id: "tracking", label: "Tracking", icon: "pin", color: "#10b981", base: 15, cap: 200, x: C1, y: R[3] },
      { id: "pagos", label: "Pagos", icon: "card", color: "#f59e0b", base: 120, cap: 100, x: C2, y: R[1], critical: true },
      { id: "repartidores", label: "Repartidores", icon: "truck", color: "#ef4444", base: 45, cap: 260, x: C2, y: R[3] },
      { id: "notif", label: "Notificaciones", icon: "bell", color: "#ec4899", base: 60, cap: 120, x: C3, y: R[2] },
    ],
    journeys: [
      { id: "explorar", label: "Explorar menús", share: 0.42, hops: [{ from: "gw", to: "restaurantes" }] },
      { id: "login", label: "Iniciar sesión", share: 0.08, hops: [{ from: "gw", to: "usuarios" }] },
      {
        id: "pedir",
        label: "Pedir comida",
        share: 0.2,
        hops: [
          { from: "gw", to: "pedidos" },
          { from: "pedidos", to: "restaurantes" },
          { from: "pedidos", to: "pagos" },
          { from: "pedidos", to: "repartidores", async: true },
          { from: "pedidos", to: "notif", async: true, optional: true },
        ],
      },
      { id: "seguir", label: "Seguir al repartidor", share: 0.3, hops: [{ from: "gw", to: "tracking" }, { from: "tracking", to: "repartidores" }] },
    ],
  },
  {
    id: "streaming",
    label: "Streaming de video",
    broker: { x: C2, y: 262 },
    svcs: [
      { id: "usuarios", label: "Usuarios", icon: "user", color: "#0ea5e9", base: 20, cap: 330, x: C1, y: R[0] },
      { id: "catalogo", label: "Catálogo", icon: "grid", color: "#8b5cf6", base: 30, cap: 260, x: C1, y: R[1], cacheable: true },
      { id: "reproduccion", label: "Reproducción", icon: "play", color: "#ef4444", base: 50, cap: 200, x: C1, y: R[2] },
      { id: "facturacion", label: "Facturación", icon: "card", color: "#f59e0b", base: 110, cap: 60, x: C1, y: R[3], critical: true },
      { id: "recomendaciones", label: "Recomendaciones", icon: "sparkle", color: "#ec4899", base: 140, cap: 220, x: C2, y: R[0] + 40 },
      { id: "analitica", label: "Analítica", icon: "chart", color: "#14b8a6", base: 30, cap: 400, x: C3, y: 262 },
    ],
    journeys: [
      { id: "inicio", label: "Pantalla de inicio", share: 0.4, hops: [{ from: "gw", to: "catalogo" }, { from: "catalogo", to: "recomendaciones", optional: true }] },
      { id: "ver", label: "Ver un video", share: 0.42, hops: [{ from: "gw", to: "reproduccion" }, { from: "reproduccion", to: "usuarios" }, { from: "reproduccion", to: "analitica", async: true, optional: true }] },
      { id: "login", label: "Iniciar sesión", share: 0.1, hops: [{ from: "gw", to: "usuarios" }] },
      { id: "suscribir", label: "Suscribirse", share: 0.08, hops: [{ from: "gw", to: "facturacion" }, { from: "facturacion", to: "usuarios" }, { from: "facturacion", to: "analitica", async: true, optional: true }] },
    ],
  },
];

export const REPLICA_COST = 25; // USD al mes por réplica
const TIMEOUT = 3000;
const BREAKER_TIMEOUT = 800;
const NET = 4;

export function simulate(t: Template, d: Design, c: Chaos): Result {
  const rps = c.traffic * 100;
  const byId = Object.fromEntries(t.svcs.map((s) => [s.id, s]));
  const isAsync = (h: Hop) => h.async && d.broker;

  // 1) carga por servicio
  const load: Record<string, number> = Object.fromEntries(t.svcs.map((s) => [s.id, 0]));
  for (const j of t.journeys) for (const h of j.hops) load[h.to] += rps * j.share * (d.cache && byId[h.to].cacheable && h.from === "gw" ? 0.4 : 1);

  // 2) servicios con problemas y quién queda bloqueado esperándolos (sin breaker)
  const failing = new Set([...c.down, ...c.slow]);
  const blocked = new Set<string>();
  if (!d.breaker) for (const j of t.journeys) for (const h of j.hops) if (!isAsync(h) && failing.has(h.to) && h.from !== "gw") blocked.add(h.from);

  // 3) utilización, latencia y errores por servicio
  const svcs: Record<string, SvcOut> = {};
  for (const s of t.svcs) {
    const r = Math.max(1, d.replicas[s.id] ?? 1);
    const cap = r * s.cap * (blocked.has(s.id) ? 0.25 : 1);
    const util = load[s.id] / cap;
    const base = s.base * (c.slow.includes(s.id) ? 25 : 1);
    let latency = base / (1 - Math.min(util, 0.92));
    let err = util > 1 ? 1 - 1 / util : 0;
    if (c.down.includes(s.id)) {
      err = 1;
      latency = d.breaker ? 5 : TIMEOUT;
    } else if (c.slow.includes(s.id) && d.breaker && latency > BREAKER_TIMEOUT) {
      err = 1;
      latency = BREAKER_TIMEOUT;
    }
    latency = Math.min(latency, TIMEOUT);
    svcs[s.id] = { id: s.id, load: load[s.id], util, latency, err, failing: failing.has(s.id), blocked: blocked.has(s.id) };
  }

  // 4) recorridos de usuario
  let queued = false;
  const journeys: JourneyOut[] = t.journeys.map((j) => {
    let latency = d.gateway ? 6 : 0;
    let ok = 1;
    let degraded = 0;
    for (const h of j.hops) {
      const s = svcs[h.to];
      if (isAsync(h)) {
        latency += 5; // solo publicar en el broker
        if (s.err > 0.5) queued = true;
        continue;
      }
      latency += s.latency + NET;
      if (s.err > 0) {
        if (h.optional && d.breaker) degraded += ok * s.err;
        else ok *= 1 - s.err;
      }
    }
    return { id: j.id, label: j.label, share: j.share, latency: Math.round(latency), ok, degraded: Math.min(degraded, ok) };
  });

  const errorRate = journeys.reduce((n, j) => n + j.share * (1 - j.ok), 0);
  const degradedRate = journeys.reduce((n, j) => n + j.share * j.degraded, 0);
  const avg = journeys.reduce((n, j) => n + j.share * j.latency, 0);
  const sorted = [...journeys].sort((a, b) => b.latency - a.latency);
  let acc = 0;
  let p95 = sorted[0].latency;
  for (const j of sorted) {
    acc += j.share;
    p95 = j.latency;
    if (acc >= 0.05) break;
  }
  p95 = Math.round(p95 * 1.15);

  const replicas = t.svcs.reduce((n, s) => n + Math.max(1, d.replicas[s.id] ?? 1), 0);
  const cost = replicas * REPLICA_COST + (d.gateway ? 40 : 0) + (d.broker ? 60 : 0) + (d.cache ? 30 : 0);

  // 5) recomendaciones
  const tips: Tip[] = [];
  for (const s of t.svcs) {
    const o = svcs[s.id];
    if (c.down.includes(s.id)) continue;
    if (o.blocked) tips.push({ tone: "bad", text: `${s.label} se queda sin hilos esperando a un servicio caído o lento: falla en cascada. Activa circuit breakers.` });
    else if (o.util > 1) tips.push({ tone: "bad", text: `${s.label} está sobrecargado (${Math.round(o.util * 100)}%) y rechaza peticiones: agrega réplicas${s.cacheable && !d.cache ? " o activa la caché" : ""}.` });
    else if (o.util > 0.8) tips.push({ tone: "warn", text: `${s.label} está al ${Math.round(o.util * 100)}%: cerca del límite, la latencia se dispara.` });
    else if (o.util < 0.2 && (d.replicas[s.id] ?? 1) > 1) tips.push({ tone: "info", text: `${s.label} está sobredimensionado (${Math.round(o.util * 100)}%): puedes ahorrar quitando réplicas.` });
  }
  for (const s of t.svcs) if (s.critical && (d.replicas[s.id] ?? 1) < 2) tips.push({ tone: "warn", text: `${s.label} es crítico y tiene una sola réplica: un punto único de falla.` });
  for (const id of [...c.down, ...c.slow]) {
    const hops = t.journeys.flatMap((j) => j.hops.filter((h) => h.to === id));
    if (d.broker && hops.every((h) => h.async)) continue;
    const opt = hops.some((h) => h.optional || h.async);
    if (opt && !d.broker && t.journeys.some((j) => j.hops.some((h) => h.to === id && h.async))) tips.push({ tone: "warn", text: `Con un broker de eventos, ${byId[id].label} caído no afectaría a quien lo llama: sus mensajes esperarían en cola.` });
    else if (opt && !d.breaker) tips.push({ tone: "warn", text: `${byId[id].label} es opcional: con circuit breaker se respondería sin él (respuesta degradada) en vez de fallar.` });
  }
  if (!d.gateway) tips.push({ tone: "info", text: `Sin API Gateway los clientes conocen ${t.svcs.length} direcciones y cada servicio valida tokens por su cuenta.` });
  if (!d.breaker && !c.down.length && !c.slow.length) tips.push({ tone: "info", text: "Sin circuit breakers todo va bien… hasta que algo falle. Prueba a tumbar un servicio." });
  if (queued) tips.push({ tone: "good", text: "Hay mensajes en cola esperando a un servicio caído; se procesarán cuando vuelva, sin perder nada." });
  if (!tips.length) tips.push({ tone: "good", text: "Diseño sano para estas condiciones. Sube el tráfico o provoca una falla para ponerlo a prueba." });

  const maxUtil = Math.max(...Object.values(svcs).filter((s) => !c.down.includes(s.id)).map((s) => s.util));
  const scores = {
    perf: clamp(100 - (p95 - 150) / 12),
    resil: clamp(100 - errorRate * 220 - (d.breaker ? 0 : 15) - (d.broker ? 0 : 10) - t.svcs.filter((s) => s.critical && (d.replicas[s.id] ?? 1) < 2).length * 12),
    scale: clamp(100 - Math.max(0, maxUtil - 0.5) * 120),
    cost: clamp(100 - (cost - 200) / 6),
  };

  return { svcs, journeys, rps, p95, avg: Math.round(avg), errorRate, degradedRate, queued, cost, replicas, tips: tips.slice(0, 6), scores };
}

const clamp = (n: number) => Math.round(Math.max(0, Math.min(100, n)));

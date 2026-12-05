"use client";

import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/icons";
import { Btn, C, Chips, Code, H, Idea, Lead, Log, Note, Packets, Scene, SpeedCtx, Stat, Svc, tint, Toggle, useFlow, useLog, useLoop, once, Wire, type Flow, type NodeMap } from "./kit";

/**
 * Lección 9: estrategias de despliegue en detalle.
 * Simula 12 usuarios, un balanceador y los pods de v1/v2 con su ciclo de vida
 * (creando → readiness → listo → drenando), análisis automático y rollback.
 */

export function LessonRollout() {
  return (
    <div className="space-y-4">
      <Lead>
        Publicar una versión nueva es el momento más arriesgado en la vida de un servicio. Cada estrategia equilibra cuatro cosas: <b className="text-ctp-text">si hay tiempo sin servicio</b>, <b className="text-ctp-text">cuántos usuarios ven un posible bug</b>, <b className="text-ctp-text">qué tan rápido se vuelve atrás</b> y <b className="text-ctp-text">cuánta infraestructura extra cuesta</b>. Elige una estrategia y un escenario realista para la versión 2.4.0 de la tienda, y mira qué le pasa a cada cliente.
      </Lead>
      <Rollout />
      <H>Lo que hace posible desplegar sin cortes</H>
      <div className="grid gap-3 @3xl:grid-cols-2">
        <Idea icon="check" title="Readiness y liveness probes">
          <b>Readiness</b> responde «¿puedo recibir tráfico?»: hasta que no pasa, el balanceador no le manda peticiones al pod. <b>Liveness</b> responde «¿sigo vivo?»: si falla, Kubernetes reinicia el contenedor.
        </Idea>
        <Idea icon="inbox" title="Drenar conexiones" color={C.peach}>
          Antes de apagar un pod se le quita del balanceador y se le deja terminar lo que está atendiendo (preStop + terminationGracePeriod). Sin esto, cada despliegue corta peticiones a medias.
        </Idea>
        <Idea icon="key" title="Feature flags" color="#8b5cf6">
          Desplegar ≠ lanzar. El código nuevo llega apagado y se enciende por usuario, país o porcentaje sin volver a desplegar. Si falla, se apaga el flag en segundos.
        </Idea>
        <Idea icon="chart" title="Análisis automático" color={C.green}>
          Una persona mirando gráficas a las 3 a.m. no escala. Herramientas como Argo Rollouts o Flagger consultan Prometheus en cada paso y revierten solas si los errores o la latencia pasan el umbral.
        </Idea>
      </div>
      <H>La base de datos: expandir y contraer</H>
      <Lead>Durante cualquier despliegue sin cortes conviven v1 y v2, así que el esquema debe servir a las dos a la vez. Un cambio incompatible (renombrar una columna) se reparte en tres despliegues:</Lead>
      <ExpandContract />
      <Code
        lang="Kubernetes · probes y apagado ordenado"
        code={`containers:
  - name: tienda
    image: tienda-api:2.4.0
    readinessProbe:            # ¿puede recibir tráfico?
      httpGet: { path: /ready, port: 8080 }
      periodSeconds: 2
    livenessProbe:             # ¿sigue vivo o hay que reiniciarlo?
      httpGet: { path: /live, port: 8080 }
      periodSeconds: 10
    lifecycle:
      preStop:                 # sale del balanceador y termina lo pendiente
        exec: { command: ["sleep", "10"] }
terminationGracePeriodSeconds: 30`}
      />
      <Note tone="good" title="Regla de oro">
        Despliega seguido y en cambios pequeños. Un despliegue con 3 cambios se entiende y se revierte fácil; uno con 300 cambios es una apuesta.
      </Note>
    </div>
  );
}

// ── Modelo ───────────────────────────────────────────────────────────────

type Strat = "recreate" | "rolling" | "bluegreen" | "canary" | "ab" | "shadow";
type Bug = "none" | "pay" | "search" | "leak";
type PSt = "creating" | "probing" | "ready" | "draining";
type Pod = { id: string; v: 1 | 2; slot: number; st: PSt; readyAt: number };
type Route = { mode: "pods" | "weight" | "segment" | "mirror"; w: number };
type User = { last: "-" | "v1" | "v2" | "503"; bad: boolean; hurt: boolean };
type Sample = { t: number; v: 1 | 2; ep: number; err: boolean; lat: number; shadow: boolean };
type Point = { s: number; cap: number; e1: number | null; e2: number | null; l1: number | null; l2: number | null };
type Worst = { ep: string; what: string } | null;
type Verdict = { label: string; left: number; total: number; done: boolean; ok: boolean; e2: number | null; p2: number | null; p1: number | null; lim: number; n2: number; worst: Worst };
type Access = { id: number; t: string; ep: string; code: number; v: string; ms: number; who: string };

/** Endpoints de la tienda con su peso en el tráfico y su latencia normal. */
const EPS = [
  { name: "GET /api/productos", w: 0.55, lat: [40, 90] },
  { name: "POST /api/carrito", w: 0.25, lat: [60, 120] },
  { name: "POST /api/pagar", w: 0.12, lat: [180, 320] },
  { name: "GET /api/pedidos", w: 0.08, lat: [80, 150] },
] as const;
const pickEp = () => {
  let r = Math.random();
  for (let i = 0; i < EPS.length; i++) if ((r -= EPS[i].w) < 0) return i;
  return 0;
};
/** Cada punto animado representa este número de peticiones reales. */
const BATCH = 10;

const SCEN: Record<Bug, { label: string; change: string; detail: string; color: string }> = {
  none: { label: "Release sana", change: "feat(checkout): pago con Apple Pay", detail: "Sin defectos. Sirve para ver el costo y la duración de cada estrategia.", color: C.green },
  pay: {
    label: "Error 500 al pagar",
    change: "refactor(impuestos): nuevo cálculo de IVA por región",
    detail: "NullPointerException cuando la dirección no tiene código postal: falla ~60% de POST /api/pagar. El resto de la tienda funciona.",
    color: C.red,
  },
  search: {
    label: "Búsqueda lenta",
    change: "feat(catálogo): filtrar productos por marca",
    detail: "La consulta nueva hace un escaneo completo de la tabla (falta un índice): GET /api/productos pasa de 60 ms a ~900 ms.",
    color: C.yellow,
  },
  leak: {
    label: "Fuga de memoria",
    change: "perf(precios): caché en memoria de precios",
    detail: "La caché nunca se vacía: cada pod v2 se vuelve más lento con los minutos hasta dar timeouts (504). Al principio parece sana.",
    color: C.peach,
  },
};

const PEOPLE = ["Ana · Bogotá", "Luis · CDMX", "Sofía · Lima", "Diego · Santiago", "Vale · Medellín", "Mateo · Buenos Aires", "Camila · Quito", "Javier · Madrid", "Lucía · Montevideo", "Andrés · Cali", "Paula · Guadalajara", "Tomás · Caracas"];
type Phase = "idle" | "running" | "done" | "rolledback";

const V1 = "#3b82f6";
const V2 = "#10b981";
const N = 4;
const USERS = 12;
const BETA = new Set([1, 4, 7, 10]);
const MIN_SAMPLES = 40;
const LB = { x: 265, y: 200 };
const QA = { x: 265, y: 58 };
const SINK = { x: 265, y: 342 };
const ROW = { 1: 118, 2: 286 } as const;
const podX = (slot: number) => 452 + slot * 118;
const userY = (i: number) => 40 + i * 28;
const PRESETS = [
  [20, 50, 100],
  [10, 25, 50, 100],
  [5, 10, 25, 50, 100],
];

const initPods = (): Pod[] => [0, 1, 2, 3].map((i) => ({ id: `a${i}`, v: 1, slot: i, st: "ready", readyAt: 0 }));
const initUsers = (): User[] => Array.from({ length: USERS }, () => ({ last: "-", bad: false, hurt: false }));
const defaultRoute = (s: Strat): Route => (s === "recreate" || s === "rolling" ? { mode: "pods", w: 0 } : { mode: "weight", w: 0 });

const p95 = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return Math.round(s[Math.max(0, Math.ceil(s.length * 0.95) - 1)]);
};
const pct = (x: number | null) => (x === null ? "—" : `${(x * 100).toFixed(x > 0 && x < 0.1 ? 1 : 0)}%`);

function capacity(ps: Pod[], r: Route) {
  const ready = ps.filter((p) => p.st === "ready");
  const n1 = ready.filter((p) => p.v === 1).length;
  const n2 = ready.length - n1;
  if (r.mode === "pods" || r.mode === "segment") return n1 + n2;
  if (r.mode === "mirror") return n1 || n2;
  return (r.w < 100 || !n2 ? n1 : 0) + (r.w > 0 || !n1 ? n2 : 0);
}

const META: Record<Strat, { label: string; story: string; when: string; tone: "hl" | "good" | "warn"; steps: (preset: number[]) => string[] }> = {
  recreate: {
    label: "Recreate",
    story: "Apaga todos los pods de v1 y después crea los de v2. Es lo más simple y nunca conviven dos versiones, pero entre medias no hay nadie atendiendo: todos los usuarios reciben 503.",
    when: "Entornos de desarrollo, procesos batch, o cuando v1 y v2 no pueden convivir (por ejemplo, un cambio de esquema incompatible).",
    tone: "warn",
    steps: () => ["Apagar todos los pods v1", "Crear v2 y esperar readiness", "Verificar métricas", "Completo"],
  },
  rolling: {
    label: "Rolling update",
    story: "Reemplaza los pods por lotes. maxSurge dice cuántos pods extra se pueden crear y maxUnavailable cuántos pueden faltar. No hay corte, pero durante el despliegue v1 y v2 atienden a la vez y un bug en v2 lo sufre una parte creciente del tráfico.",
    when: "Es la estrategia por defecto de Kubernetes: sirve para la mayoría de los cambios compatibles hacia atrás.",
    tone: "hl",
    steps: () => ["Plan del rollout", "Pod 1 de 4", "Pod 2 de 4", "Pod 3 de 4", "Pod 4 de 4", "Completo"],
  },
  bluegreen: {
    label: "Blue / Green",
    story: "Levanta un entorno verde completo con v2, lo prueba sin usuarios y cambia todo el tráfico de golpe. Volver atrás es instantáneo (el azul sigue encendido), a cambio de pagar el doble de máquinas un rato.",
    when: "Cuando necesitas un rollback inmediato y probar la versión entera antes de exponerla, y puedes pagar la capacidad duplicada.",
    tone: "hl",
    steps: () => ["Levantar entorno verde", "Pruebas de humo (QA)", "Cambiar el tráfico a verde", "Observar métricas", "Apagar el entorno azul", "Completo"],
  },
  canary: {
    label: "Canary",
    story: "Manda primero un porcentaje pequeño del tráfico a v2 y lo sube por pasos mientras las métricas estén sanas. Si algo falla, solo lo notó esa fracción de usuarios y el rollback es automático. Aquí cada paso dura segundos; en producción, cada pausa dura de 5 minutos a varias horas.",
    when: "Servicios con mucho tráfico y métricas confiables. Es el estándar en empresas que despliegan muchas veces al día.",
    tone: "good",
    steps: (p) => ["Crear el pod canary", ...p.map((w) => `${w}% del tráfico a v2`), "Retirar v1", "Completo"],
  },
  ab: {
    label: "A/B testing",
    story: "No elige por porcentaje sino por quién es el usuario: los del grupo beta (β) ven la variante B y el resto la A. Se mide una métrica de negocio (conversión) y la que gana se queda.",
    when: "Para decidir entre dos versiones de una funcionalidad con datos reales, no solo para desplegar con seguridad.",
    tone: "hl",
    steps: () => ["Desplegar la variante B", "Enrutar usuarios beta → B", "Medir conversión y salud", "Decidir la ganadora", "Completo"],
  },
  shadow: {
    label: "Shadow",
    story: "Cada petición real se copia a v2, pero su respuesta se descarta: los usuarios siempre reciben la de v1. Así se prueba v2 con tráfico de producción sin que nadie la vea.",
    when: "Reescrituras grandes o cambios de rendimiento. Cuidado con los efectos secundarios: v2 no debe cobrar ni enviar correos dos veces.",
    tone: "good",
    steps: () => ["Desplegar v2 en sombra", "Duplicar el tráfico (mirror)", "Comparar respuestas", "Decidir", "Completo"],
  },
};

const ORDER: Strat[] = ["recreate", "rolling", "bluegreen", "canary", "ab", "shadow"];

// ── Simulador ────────────────────────────────────────────────────────────

function Rollout() {
  const speed = useContext(SpeedCtx);
  const [strat, setStrat] = useState<Strat>("canary");
  const [bug, setBug] = useState<Bug>("none");
  const [auto, setAuto] = useState(true);
  const [stepMode, setStepMode] = useState(false);
  const [paused, setPaused] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [surge, setSurge] = useState(1);
  const [unavail, setUnavail] = useState(0);
  const [preset, setPreset] = useState(0);
  const [pods, setPods] = useState<Pod[]>(initPods);
  const [route, setRouteS] = useState<Route>(() => defaultRoute("canary"));
  const [users, setUsers] = useState<User[]>(initUsers);
  const [hits, setHits] = useState<Record<string, number>>({});
  const [hist, setHist] = useState<Point[]>([]);
  const [down, setDown] = useState(0);
  const [peak, setPeak] = useState(N);
  const [rb, setRb] = useState<number | null>(null);
  const [dur, setDur] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [step, setStep] = useState({ i: -1, fail: false });
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [conv, setConv] = useState({ aV: 0, aC: 0, bV: 0, bC: 0 });
  const [accessLog, setAccess] = useState<Access[]>([]);
  const [lines, log, clearLog] = useLog(80);
  const [flow, pkts] = useFlow();
  const [ctl, ctlPkts] = useFlow();

  // fuente de verdad para los guiones (el estado de React es su reflejo)
  const podsRef = useRef<Pod[]>(initPods());
  const routeRef = useRef<Route>(defaultRoute("canary"));
  const samples = useRef<Sample[]>([]);
  const convRef = useRef({ aV: 0, aC: 0, bV: 0, bC: 0 });
  const t0 = useRef(0);
  const seq = useRef(10);
  const cfg = useRef({ bug, auto, stepMode, paused, speed, strat, next: false });
  useEffect(() => {
    cfg.current = { ...cfg.current, bug, auto, stepMode, paused, speed, strat };
  });

  const steps = META[strat].steps(PRESETS[preset]);

  // ── utilidades de los guiones ──
  const el = () => ((performance.now() - t0.current) * cfg.current.speed) / 1000;
  const say = (text: string, tone?: Parameters<typeof log>[1]) => log(t0.current ? `[${el().toFixed(1).padStart(5)} s] ${text}` : text, tone);
  const mut = (fn: (ps: Pod[]) => Pod[]) => {
    podsRef.current = fn(podsRef.current);
    const ps = podsRef.current;
    setPods(ps);
    setPeak((p) => Math.max(p, ps.length));
  };
  const setRoute = (r: Route) => {
    routeRef.current = r;
    setRouteS(r);
  };
  const alive = (v: 1 | 2) => podsRef.current.filter((p) => p.v === v && p.st !== "draining");
  const readyOf = (v: 1 | 2) => podsRef.current.filter((p) => p.v === v && p.st === "ready");
  const freeSlot = (v: 1 | 2) => [0, 1, 2, 3].find((s) => !podsRef.current.some((p) => p.v === v && p.slot === s)) ?? 0;
  const setSt = (id: string, st: PSt) => mut((ps) => ps.map((p) => (p.id === id ? { ...p, st, readyAt: st === "ready" ? performance.now() : p.readyAt } : p)));
  const go = (i: number) => setStep({ i, fail: false });

  const startPod = async (v: 1 | 2, slot: number) => {
    const id = `${v === 1 ? "a" : "b"}${++seq.current}`;
    mut((ps) => [...ps, { id, v, slot, st: "creating", readyAt: 0 }]);
    await ctl.sleep(800);
    setSt(id, "probing");
    await ctl.sleep(700);
    setSt(id, "ready");
    return id;
  };
  const stopPod = async (id: string) => {
    setSt(id, "draining");
    await ctl.sleep(900);
    mut((ps) => ps.filter((p) => p.id !== id));
  };

  const gate = async () => {
    if (cfg.current.stepMode) {
      cfg.current.next = false;
      setWaiting(true);
      while (!cfg.current.next && cfg.current.stepMode) await ctl.sleep(120);
      cfg.current.next = false;
      setWaiting(false);
    }
    while (cfg.current.paused) await ctl.sleep(120);
  };

  const analyze = async (label: string, ms: number) => {
    const start = performance.now();
    const win = () => samples.current.filter((s) => s.t >= start);
    setVerdict({ label, left: ms, total: ms, done: false, ok: true, e2: null, p2: null, p1: null, lim: 300, n2: 0, worst: null });
    say(`Análisis «${label}»: observando errores y latencia de v2…`, "dim");
    let waited = 0;
    for (;;) {
      await ctl.sleep(250);
      waited += 250;
      const n2 = win().filter((s) => s.v === 2).length;
      setVerdict((v) => v && { ...v, left: Math.max(0, ms - waited), n2 });
      if (waited >= ms && (n2 >= MIN_SAMPLES || waited >= ms * 3)) break;
    }
    const w = win();
    const s2 = w.filter((s) => s.v === 2);
    const s1 = w.filter((s) => s.v === 1);
    const e2 = s2.length ? s2.filter((s) => s.err).length / s2.length : null;
    const p2 = p95(s2.filter((s) => !s.err).map((s) => s.lat));
    const p1 = p95(s1.filter((s) => !s.err).map((s) => s.lat));
    const lim = Math.max(300, 2 * (p1 ?? 150));
    const ok = s2.length < 20 || ((e2 ?? 0) <= 0.02 && (p2 ?? 0) <= lim);
    // endpoint más afectado, como en un panel de Grafana por ruta
    let worst: Worst = null;
    let score = 1;
    for (let i = 0; i < EPS.length; i++) {
      const xs = s2.filter((s) => s.ep === i);
      if (xs.length < 3) continue;
      const er = xs.filter((s) => s.err).length / xs.length;
      const pl = p95(xs.filter((s) => !s.err).map((s) => s.lat)) ?? 0;
      const sc = Math.max(er / 0.02, pl / lim);
      if (sc > score) {
        score = sc;
        worst = { ep: EPS[i].name, what: er > 0.02 ? `${pct(er)} de errores` : `p95 ${pl} ms` };
      }
    }
    setVerdict({ label, left: 0, total: ms, done: true, ok, e2, p2, p1, lim, n2: s2.length, worst });
    const wtxt = worst ? ` · peor: ${worst.ep} (${worst.what})` : "";
    if (ok) say(`✓ ${label}: v2 sana (${s2.length} peticiones · errores ${pct(e2)} · p95 ${p2 ?? "—"} ms)`, "good");
    else say(`✗ ${label}: errores ${pct(e2)} · p95 ${p2 ?? "—"} ms (límites: 2% y ${lim} ms)${wtxt}`, "bad");
    return ok;
  };

  const rollback = async () => {
    const t = performance.now();
    say("↩ Rollback: volviendo a v1", "warn");
    if (routeRef.current.mode !== "pods") setRoute({ mode: "weight", w: 0 });
    // pods a medio crear o drenar quedan en limpio
    mut((ps) => ps.filter((p) => !(p.v === 1 && p.st !== "ready")));
    if (cfg.current.strat === "recreate") {
      say("Recreate no tiene a dónde volver: hay que apagar v2 y recrear v1 (otro corte)", "bad");
      await Promise.all(podsRef.current.filter((p) => p.v === 2).map((p) => stopPod(p.id)));
    }
    const need = [0, 1, 2, 3].filter((s) => !podsRef.current.some((p) => p.v === 1 && p.slot === s));
    if (need.length) say(`Recreando ${need.length} pod(s) v1…`, "dim");
    await Promise.all(need.map((s) => startPod(1, s)));
    await Promise.all(podsRef.current.filter((p) => p.v === 2 && p.st !== "draining").map((p) => stopPod(p.id)));
    const secs = ((performance.now() - t) * cfg.current.speed) / 1000;
    setRb(secs);
    setPhase("rolledback");
    say(`✓ Rollback completo en ${secs.toFixed(1)} s: todo el tráfico en v1`, "good");
  };

  const fail = async (why: string) => {
    setStep((s) => ({ ...s, fail: true }));
    say(why, "bad");
    await rollback();
    return false;
  };

  /** Analiza y decide: con análisis automático revierte; sin él, sigue de largo. */
  const check = async (label: string, ms: number, why: string) => {
    if (await analyze(label, ms)) return true;
    if (cfg.current.auto) {
      await fail(why);
      return false;
    }
    say("⚠ Las métricas están mal, pero el análisis automático está apagado: nadie detiene el despliegue", "warn");
    return true;
  };

  // ── guiones por estrategia ──
  const scripts: Record<Strat, () => Promise<boolean>> = {
    recreate: async () => {
      go(0);
      await gate();
      say("Recreate: se apagan TODOS los pods v1 a la vez", "warn");
      await Promise.all(alive(1).map((p) => stopPod(p.id)));
      say("⚠ No queda ningún pod: el balanceador responde 503 a todos", "bad");
      go(1);
      await gate();
      say("Creando 4 pods v2 (descargar imagen, arrancar, readiness)…", "dim");
      await Promise.all([0, 1, 2, 3].map((s) => startPod(2, s)));
      say("v2 lista: el servicio vuelve", "accent");
      go(2);
      await gate();
      return check("Verificación", 2500, "✗ v2 falla con el 100% del tráfico");
    },

    rolling: async () => {
      go(0);
      say(`Rolling update · maxSurge=${surge} · maxUnavailable=${unavail}`, "accent");
      say(`Nunca habrá más de ${N + surge} pods ni menos de ${N - unavail} listos`, "dim");
      await gate();
      let batch = 0;
      while (alive(1).length || readyOf(2).length < N) {
        const live = podsRef.current.filter((p) => p.st !== "draining");
        const ready = live.filter((p) => p.st === "ready");
        const create = Math.min(N - alive(2).length, N + surge - live.length);
        const kill = Math.min(readyOf(1).length, ready.length - (N - unavail));
        if (create <= 0 && kill <= 0) {
          await ctl.sleep(200);
          continue;
        }
        batch++;
        const jobs: Promise<unknown>[] = [];
        for (let k = 0; k < Math.max(0, create); k++) jobs.push(startPod(2, freeSlot(2)));
        for (const p of readyOf(1).slice(0, Math.max(0, kill))) jobs.push(stopPod(p.id));
        say(`Lote ${batch}: ${[create > 0 && `+${create} pod v2`, kill > 0 && `−${kill} pod v1`].filter(Boolean).join(" · ")}`, "dim");
        await Promise.all(jobs);
        go(Math.min(N, readyOf(2).length + 1));
        if (create > 0 && readyOf(2).length && !(await check(`Lote ${batch}`, 1500, "✗ v2 empeora las métricas → kubectl rollout undo"))) return false;
        await gate();
      }
      return true;
    },

    bluegreen: async () => {
      go(0);
      await gate();
      say("Blue/Green: se levanta un entorno verde completo, sin tráfico real", "accent");
      await Promise.all([0, 1, 2, 3].map((s) => startPod(2, s)));
      say("Entorno verde listo (pagando el doble de pods)", "warn");
      go(1);
      await gate();
      say("QA ejecuta pruebas de humo contra el entorno verde…", "dim");
      let fails = 0;
      const TESTS = ["GET /salud", "GET /api/productos?q=zapatos", "POST /api/carrito", "POST /api/pagar (tarjeta, Bogotá 110111)", "POST /api/pagar (dirección sin código postal)", "GET /api/pedidos"];
      for (let k = 0; k < TESTS.length; k++) {
        const list = readyOf(2);
        const p = list[k % list.length];
        await ctl.send("qa", p.id, { ms: 380, r: 4, color: C.peach });
        const bad = cfg.current.bug === "pay" && k === 4;
        if (bad) {
          fails++;
          ctl.ping(p.id, C.red);
        }
        say(`  ${bad ? "✗" : "✓"} ${TESTS[k]} → ${bad ? "500 Internal Server Error" : "200 OK"}`, bad ? "bad" : "dim");
        await ctl.send(p.id, "qa", { ms: 340, r: 3.5, color: bad ? C.red : C.green });
      }
      if (fails) {
        say(`✗ ${fails}/${TESTS.length} pruebas de humo fallaron`, "bad");
        if (cfg.current.auto) return fail("Se cancela antes de cambiar el tráfico: ningún usuario vio v2");
        say("⚠ Se ignoran las pruebas y se sigue adelante…", "warn");
      } else say(`✓ ${TESTS.length}/${TESTS.length} pruebas de humo OK${cfg.current.bug !== "none" ? " (pero no miden la latencia ni el uso de memoria con carga real)" : ""}`, "good");
      go(2);
      await gate();
      setRoute({ mode: "weight", w: 100 });
      say("Service.selector → color: green. El 100% del tráfico cambia en un instante", "accent");
      go(3);
      if (!(await check("Observación", 2500, "✗ v2 no está sana con tráfico real → el selector vuelve a azul"))) return false;
      go(4);
      await gate();
      say("Se apaga el entorno azul", "dim");
      await Promise.all(alive(1).map((p) => stopPod(p.id)));
      return true;
    },

    canary: async () => {
      const ws = PRESETS[preset];
      go(0);
      await gate();
      say("Canary: se crea un solo pod v2, todavía sin tráfico", "accent");
      await startPod(2, 0);
      for (let k = 0; k < ws.length; k++) {
        const w = ws[k];
        go(1 + k);
        await gate();
        const want = Math.max(1, Math.ceil((N * w) / 100));
        const add = want - alive(2).length;
        if (add > 0) {
          say(`Escalando v2 a ${want} pods para aguantar el ${w}%`, "dim");
          await Promise.all(Array.from({ length: add }, () => startPod(2, freeSlot(2))));
        }
        setRoute({ mode: "weight", w });
        say(`setWeight ${w}: el ${w}% del tráfico va a v2`, "accent");
        if (!(await check(`Paso ${w}%`, 2500, `✗ Umbral superado con el ${w}% del tráfico → setWeight 0`))) return false;
      }
      go(1 + ws.length);
      await gate();
      say("v2 promovida: se retiran los pods v1", "dim");
      await Promise.all(alive(1).map((p) => stopPod(p.id)));
      return true;
    },

    ab: async () => {
      go(0);
      await gate();
      say("Se despliega la variante B (1 pod)", "accent");
      await startPod(2, 0);
      go(1);
      await gate();
      convRef.current = { aV: 0, aC: 0, bV: 0, bC: 0 };
      setConv(convRef.current);
      setRoute({ mode: "segment", w: 0 });
      say("Regla: header x-grupo=beta → B; el resto → A", "accent");
      go(2);
      if (!(await check("Experimento", 4000, "✗ La variante B no está sana: se apaga el experimento"))) return false;
      go(3);
      await gate();
      const c = convRef.current;
      const a = c.aV ? c.aC / c.aV : 0;
      const b = c.bV ? c.bC / c.bV : 0;
      if (c.bV && b > a * 1.05) {
        say(`B convierte ${pct(b)} vs A ${pct(a)} → gana B y se lanza a todos`, "good");
        await Promise.all([1, 2, 3].map((s) => startPod(2, s)));
        setRoute({ mode: "weight", w: 100 });
        await Promise.all(alive(1).map((p) => stopPod(p.id)));
      } else {
        say(`B no mejora (${pct(b)} vs ${pct(a)}) → se queda A y se retira B`, "warn");
        setRoute({ mode: "weight", w: 0 });
        await Promise.all(alive(2).map((p) => stopPod(p.id)));
      }
      return true;
    },

    shadow: async () => {
      go(0);
      await gate();
      say("v2 se despliega en sombra (2 pods), invisible para los usuarios", "accent");
      await Promise.all([0, 1].map((s) => startPod(2, s)));
      go(1);
      await gate();
      setRoute({ mode: "mirror", w: 0 });
      say("mirror: cada petición se copia a v2 y su respuesta se tira", "accent");
      go(2);
      const ok = await analyze("Comparación", 3500);
      go(3);
      await gate();
      if (!ok && cfg.current.auto) {
        setStep((s) => ({ ...s, fail: true }));
        say("✗ v2 falló en sombra → se descarta. Ningún usuario recibió esas respuestas", "bad");
        setRoute({ mode: "weight", w: 0 });
        await Promise.all(alive(2).map((p) => stopPod(p.id)));
        setRb(0);
        setPhase("rolledback");
        return false;
      }
      if (!ok) say("⚠ v2 falló en sombra, pero sin análisis automático se promueve igual…", "warn");
      else say("✓ v2 respondió como v1 con tráfico real → se promueve", "good");
      await Promise.all([2, 3].map((s) => startPod(2, s)));
      setRoute({ mode: "weight", w: 100 });
      await Promise.all(alive(1).map((p) => stopPod(p.id)));
      return true;
    },
  };

  const deploy = () =>
    once(async () => {
      t0.current = performance.now();
      setPhase("running");
      setRb(null);
      setDur(null);
      setVerdict(null);
      setStep({ i: 0, fail: false });
      say(`▶ Desplegando tienda-api:2.4.0 con ${META[strat].label}`, "accent");
      const ok = await scripts[strat]();
      if (!ok) return;
      setStep({ i: steps.length - 1, fail: false });
      setPhase("done");
      setDur(el());
      say(`✓ Despliegue completo en ${el().toFixed(1)} s`, "good");
    });

  const reset = (s: Strat = strat) => {
    ctl.stop();
    podsRef.current = initPods();
    setPods(podsRef.current);
    setRoute(defaultRoute(s));
    samples.current = [];
    convRef.current = { aV: 0, aC: 0, bV: 0, bC: 0 };
    setConv(convRef.current);
    t0.current = 0;
    setUsers(initUsers());
    setHits({});
    setAccess([]);
    setHist([]);
    setDown(0);
    setPeak(N);
    setRb(null);
    setDur(null);
    setPhase("idle");
    setStep({ i: -1, fail: false });
    setVerdict(null);
    setPaused(false);
    setWaiting(false);
    clearLog();
  };

  const manualRollback = () => {
    ctl.stop();
    setPaused(false);
    setWaiting(false);
    if (!t0.current) t0.current = performance.now();
    void once(async () => {
      setStep((s) => ({ ...s, fail: true }));
      say("Rollback manual", "warn");
      await rollback();
    });
  };

  // ── tráfico de producción: nunca se detiene ──
  const target = (u: number): { pod?: Pod; mirror?: Pod } => {
    const ready = podsRef.current.filter((p) => p.st === "ready");
    const r1 = ready.filter((p) => p.v === 1);
    const r2 = ready.filter((p) => p.v === 2);
    const any = (xs: Pod[]) => xs[Math.floor(Math.random() * xs.length)] as Pod | undefined;
    const r = routeRef.current;
    if (r.mode === "pods") return { pod: any(ready) };
    if (r.mode === "segment") return { pod: any(BETA.has(u) && r2.length ? r2 : r1.length ? r1 : r2) };
    if (r.mode === "mirror") return { pod: any(r1.length ? r1 : r2), mirror: r1.length ? any(r2) : undefined };
    const to2 = r2.length > 0 && (r1.length === 0 || Math.random() * 100 < r.w);
    return { pod: any(to2 ? r2 : r1) };
  };

  /** Resultado de una petición a un pod según el endpoint y el defecto de v2. */
  const outcome = (pod: Pod, ep: number) => {
    const b = cfg.current.bug;
    const [lo, hi] = EPS[ep].lat;
    let lat = lo + Math.random() * (hi - lo);
    let code = 200;
    if (pod.v === 2) {
      if (b === "pay" && ep === 2 && Math.random() < 0.6) code = 500;
      if (b === "search" && ep === 0) lat += 650 + Math.random() * 300;
      if (b === "leak") {
        const age = ((performance.now() - pod.readyAt) * cfg.current.speed) / 1000;
        lat += (age / 8) ** 2 * 200 * (0.8 + Math.random() * 0.4);
        if (lat > 1500) {
          code = 504;
          lat = 1500;
        }
      }
    }
    if (code === 200 && ep === 1) code = 201;
    return { err: code >= 500, lat: Math.round(lat), code };
  };

  /** Cada punto animado son BATCH peticiones reales: se registran todas para el análisis. */
  const record = (pod: Pod, first: { err: boolean; lat: number }, ep: number, shadow: boolean) => {
    const t = performance.now();
    samples.current.push({ t, v: pod.v, ep, err: first.err, lat: first.lat, shadow });
    for (let k = 1; k < BATCH; k++) {
      const e = pickEp();
      const o = outcome(pod, e);
      samples.current.push({ t, v: pod.v, ep: e, err: o.err, lat: o.lat, shadow });
    }
  };

  const access = (u: number, ep: number, code: number, v: string, ms: number) => {
    const d = new Date();
    const t = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}.${String(d.getMilliseconds()).padStart(3, "0")}`;
    setAccess((a) => [...a.slice(-7), { id: ++seq.current, t, ep: EPS[ep].name, code, v, ms, who: PEOPLE[u] }]);
  };

  const serve = (u: number, last: User["last"], err: boolean, lat: number, podId?: string) => {
    const bad = err || lat > 600;
    setUsers((us) => us.map((x, i) => (i === u ? { last, bad, hurt: x.hurt || bad } : x)));
    if (podId) setHits((h) => ({ ...h, [podId]: (h[podId] ?? 0) + 1 }));
    if (routeRef.current.mode === "segment" && (last === "v1" || last === "v2")) {
      const beta = BETA.has(u);
      const p = last === "v1" ? 0.22 : err ? 0 : lat > 600 ? 0.12 : 0.31;
      const c = convRef.current;
      if (!beta && last === "v1") convRef.current = { ...c, aV: c.aV + 1, aC: c.aC + p };
      else if (beta && last === "v2") convRef.current = { ...c, bV: c.bV + 1, bC: c.bC + p };
      setConv(convRef.current);
    }
  };

  const mirrorReq = async (f: Flow, p: Pod) => {
    await f.send("lb", p.id, { ms: 380, r: 2.8, color: tint(V2, 70) });
    const ep = pickEp();
    const o = outcome(p, ep);
    record(p, o, ep, true);
    const { err, lat } = o;
    if (lat > 500) await f.sleep(lat - 300);
    await f.send(p.id, "sink", { ms: 420, r: 2.8, color: err ? C.red : tint(V2, 70) });
  };

  const request = async (f: Flow, u: number) => {
    const uid = `u${u}`;
    const ep = pickEp();
    await f.send(uid, "lb", { ms: 380, r: 3.2, color: C.muted });
    const { pod, mirror } = target(u);
    if (!pod) {
      f.ping("lb", C.red);
      await f.send("lb", uid, { ms: 380, r: 3.5, color: C.red, label: "503" });
      serve(u, "503", true, 0);
      access(u, ep, 503, "—", 2);
      return;
    }
    if (mirror) void once(() => mirrorReq(f, mirror));
    const col = pod.v === 1 ? V1 : V2;
    await f.send("lb", pod.id, { ms: 380, r: 3.5, color: col });
    const o = outcome(pod, ep);
    record(pod, o, ep, false);
    const { err, lat, code } = o;
    if (lat > 500) await f.sleep(lat - 300);
    if (err) f.ping(pod.id, C.red);
    await f.send(pod.id, "lb", { ms: 340, r: 3.2, color: err ? C.red : col });
    await f.send("lb", uid, { ms: 380, r: 3.2, color: err ? C.red : col, label: err ? String(code) : undefined });
    serve(u, pod.v === 1 ? "v1" : "v2", err, lat, pod.id);
    access(u, ep, code, pod.v === 1 ? "2.3.1" : "2.4.0", lat);
  };

  useLoop(flow, "traffic", async (f) => {
    const u = Math.floor(Math.random() * USERS);
    void once(() => request(f, u));
    await f.sleep(150);
  });

  // muestreo para las gráficas y el tiempo sin servicio
  useEffect(() => {
    const h = setInterval(() => {
      const now = performance.now();
      samples.current = samples.current.filter((s) => now - s.t < 60000);
      const w = samples.current.filter((s) => now - s.t < 2500 / cfg.current.speed);
      const s1 = w.filter((s) => s.v === 1);
      const s2 = w.filter((s) => s.v === 2);
      const real = w.filter((s) => !s.shadow);
      const er = (xs: Sample[]) => (xs.length ? (xs.filter((s) => s.err).length / xs.length) * 100 : null);
      const lat = (xs: Sample[]) => p95(xs.filter((s) => !s.err).map((s) => s.lat));
      const cap = capacity(podsRef.current, routeRef.current);
      setHist((hs) => [...hs.slice(-59), { s: real.length ? (real.filter((s) => s.v === 2).length / real.length) * 100 : 0, cap: (cap / N) * 100, e1: er(s1), e2: er(s2), l1: lat(s1), l2: lat(s2) }]);
      if (cap === 0) setDown((d) => d + 0.6);
    }, 600 / speed);
    return () => clearInterval(h);
  }, [speed]);

  // ── dibujo ──
  const at: NodeMap = { lb: LB, qa: QA, sink: SINK };
  for (let i = 0; i < USERS; i++) at[`u${i}`] = { x: 46, y: userY(i) };
  for (const p of pods) at[p.id] = { x: podX(p.slot), y: ROW[p.v] };

  const ready = pods.filter((p) => p.st === "ready");
  const n1 = ready.filter((p) => p.v === 1).length;
  const n2 = ready.length - n1;
  const cap = capacity(pods, route);
  const share = route.mode === "pods" ? (ready.length ? n2 / ready.length : 0) : route.mode === "segment" ? (n2 ? BETA.size / USERS : 0) : route.mode === "mirror" ? 0 : n2 ? (n1 ? route.w / 100 : 1) : 0;
  const sharePct = Math.round(share * 100);
  const rule = route.mode === "pods" ? "reparte entre todos los pods listos" : route.mode === "segment" ? "x-grupo=beta → v2 · resto → v1" : route.mode === "mirror" ? "y copia cada petición a v2" : `peso configurado: v2 = ${route.w}%`;
  const routed = (p: Pod) => {
    if (p.st !== "ready") return false;
    if (route.mode === "pods" || route.mode === "segment" || route.mode === "mirror") return true;
    return p.v === 1 ? route.w < 100 || !n2 : route.w > 0 || !n1;
  };
  const hurt = users.filter((u) => u.hurt).length;
  const running = phase === "running";
  const hasV2 = pods.some((p) => p.v === 2);
  const blue = strat === "bluegreen";
  const sub = (p: Pod) =>
    p.st === "creating" ? "creando…" : p.st === "probing" ? "readiness…" : p.st === "draining" ? "drenando…" : routed(p) ? `listo · ${hits[p.id] ?? 0} req` : "sin tráfico";

  return (
    <div className="space-y-3">
      <Chips<Strat>
        value={strat}
        onChange={(s) => {
          setStrat(s);
          reset(s);
        }}
        options={ORDER.map((id) => ({ id, label: META[id].label }))}
      />

      <div className="space-y-2.5 rounded-2xl border border-[var(--win-line)] p-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Field label="Escenario">
            <Chips<Bug> value={bug} onChange={setBug} options={(Object.keys(SCEN) as Bug[]).map((id) => ({ id, label: SCEN[id].label, hint: SCEN[id].detail }))} />
          </Field>
          <Toggle on={auto} onChange={setAuto} tone="accent">
            Análisis automático
          </Toggle>
          <Toggle on={stepMode} onChange={setStepMode} tone="yellow">
            Paso a paso
          </Toggle>
        </div>
        {strat === "rolling" && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Field label="maxSurge">
              <Chips<string>
                value={String(surge)}
                onChange={(v) => {
                  setSurge(+v);
                  if (+v === 0 && unavail === 0) setUnavail(1);
                  reset();
                }}
                options={["0", "1", "2"].map((id) => ({ id, label: id }))}
              />
            </Field>
            <Field label="maxUnavailable">
              <Chips<string>
                value={String(unavail)}
                onChange={(v) => {
                  setUnavail(+v);
                  if (+v === 0 && surge === 0) setSurge(1);
                  reset();
                }}
                options={["0", "1", "2"].map((id) => ({ id, label: id }))}
              />
            </Field>
            <span className="text-[11.5px] text-ctp-overlay1">Entre {N - unavail} y {N + surge} pods durante el despliegue</span>
          </div>
        )}
        {strat === "canary" && (
          <Field label="Pasos">
            <Chips<string>
              value={String(preset)}
              onChange={(v) => {
                setPreset(+v);
                reset();
              }}
              options={PRESETS.map((p, i) => ({ id: String(i), label: p.join(" → ") + "%" }))}
            />
          </Field>
        )}
        <div className="flex flex-wrap items-center gap-2 border-t border-fg/5 pt-2.5">
          <Btn primary icon="play" disabled={running || phase === "done" || phase === "rolledback"} onClick={() => void deploy()}>
            Desplegar v2
          </Btn>
          {stepMode && (
            <Btn
              icon="arrowRight"
              disabled={!waiting}
              active={waiting}
              onClick={() => {
                cfg.current.next = true;
              }}
            >
              Siguiente paso
            </Btn>
          )}
          <Btn icon={paused ? "play" : "minus"} disabled={!running} active={paused} onClick={() => setPaused(!paused)}>
            {paused ? "Continuar" : "Pausar"}
          </Btn>
          <Btn icon="undo" disabled={!hasV2 || phase === "rolledback"} onClick={manualRollback}>
            Rollback
          </Btn>
          <Btn icon="reset" onClick={() => reset()}>
            Reiniciar
          </Btn>
          <span className="ml-auto text-[11.5px] text-ctp-overlay1">
            {phase === "idle" ? "Producción estable en v1 · tienda-api:2.3.1" : phase === "running" ? (paused ? "En pausa" : waiting ? "Esperando «Siguiente paso»" : "Desplegando…") : phase === "done" ? "Despliegue terminado" : "Revertido a v1"}
          </span>
        </div>
      </div>

      <Release bug={bug} />

      <Scene w={940} h={380} label={`Despliegue ${META[strat].label}`}>
        {/* entornos / filas de versiones */}
        {([1, 2] as const).map((v) => (
          <g key={v}>
            {blue && <rect x={388} y={ROW[v] - 36} width={478} height={72} rx={16} fill={tint(v === 1 ? V1 : V2, 6)} stroke={tint(v === 1 ? V1 : V2, 35)} strokeDasharray="5 4" />}
            <text x={392} y={ROW[v] - (blue ? 42 : 34)} fontSize={11} fontWeight={700} fill={v === 1 ? V1 : V2}>
              {v === 1 ? (blue ? "Entorno azul · v1 · tienda-api:2.3.1" : strat === "ab" ? "Variante A · v1 · tienda-api:2.3.1" : "v1 · versión actual · tienda-api:2.3.1") : blue ? "Entorno verde · v2 · tienda-api:2.4.0" : strat === "ab" ? "Variante B · v2 · tienda-api:2.4.0" : strat === "shadow" ? "v2 · en sombra · tienda-api:2.4.0" : "v2 · versión nueva · tienda-api:2.4.0"}
            </text>
          </g>
        ))}
        <text x={46} y={18} fontSize={10.5} fontWeight={700} textAnchor="middle" fill={C.muted}>
          Usuarios
        </text>

        {/* cables */}
        {Array.from({ length: USERS }, (_, i) => (
          <Wire key={i} a={at[`u${i}`]} b={LB} color={tint(C.text, 7)} width={1} />
        ))}
        {pods.map((p) => (
          <Wire key={p.id} a={LB} b={at[p.id]} color={routed(p) ? tint(p.v === 1 ? V1 : V2, route.mode === "mirror" && p.v === 2 ? 30 : 50) : tint(C.text, 9)} dash={!routed(p) || (route.mode === "mirror" && p.v === 2)} />
        ))}
        {strat === "shadow" && pods.filter((p) => p.v === 2).map((p) => <Wire key={`s${p.id}`} a={at[p.id]} b={SINK} bend={-30} color={tint(C.text, 12)} dash />)}
        {blue && pods.filter((p) => p.v === 2).map((p) => <Wire key={`q${p.id}`} a={QA} b={at[p.id]} color={tint(C.peach, 22)} dash />)}

        <Packets pkts={pkts} at={at} />
        <Packets pkts={ctlPkts} at={at} />

        {/* usuarios */}
        {users.map((u, i) => {
          const col = u.last === "v1" ? V1 : u.last === "v2" ? V2 : u.last === "503" ? C.red : C.muted;
          return (
            <g key={i} transform={`translate(46 ${userY(i)})`}>
              <title>{`${PEOPLE[i]}${BETA.has(i) ? " (grupo beta)" : ""} · última respuesta: ${u.last === "-" ? "ninguna" : u.last}${u.hurt ? " · ya vio un fallo" : ""}`}</title>
              <circle r={11} fill={u.last === "-" ? C.card : tint(col, 22)} stroke={u.bad ? C.red : tint(col, 70)} strokeWidth={u.bad ? 2.2 : 1.2} style={{ transition: "fill .3s, stroke .3s" }} />
              <Icon name="user" x={-6} y={-6.5} width={12} height={12} style={{ color: col }} />
              {BETA.has(i) && (
                <text x={-21} y={4} fontSize={10} fontWeight={800} textAnchor="middle" fill={strat === "ab" ? V2 : C.faint}>
                  β
                </text>
              )}
              {u.hurt && <circle cx={9} cy={-8} r={3.5} fill={C.red} stroke={C.card} strokeWidth={1.2} className="lrn-in" />}
            </g>
          );
        })}

        {/* balanceador con reparto */}
        <Svc n={{ id: "lb", ...LB, label: "Balanceador", sub: blue ? `Service → ${route.w >= 100 ? "verde" : "azul"}` : "Service / Ingress", icon: "route", color: C.accent, w: 150, h: 54 }} hot={running} state={cap === 0 ? "down" : "ok"} />
        <g>
          <rect x={LB.x - 75} y={236} width={150} height={7} rx={3.5} fill={V1} />
          <rect x={LB.x + 75 - 150 * share} y={236} width={150 * share} height={7} rx={3.5} fill={V2} style={{ transition: "x .6s, width .6s" }} />
          <text x={LB.x} y={258} fontSize={10} fontWeight={650} textAnchor="middle" fill={C.text}>
            <tspan fill={V1}>v1 {100 - sharePct}%</tspan> · <tspan fill={V2}>v2 {sharePct}%</tspan>
          </text>
          <text x={LB.x} y={271} fontSize={9.5} textAnchor="middle" fill={C.muted}>
            {rule}
          </text>
          {cap === 0 && (
            <text x={LB.x} y={162} fontSize={10.5} fontWeight={700} textAnchor="middle" fill={C.red} className="lrn-in">
              sin pods listos → 503
            </text>
          )}
        </g>
        {blue && <Svc n={{ id: "qa", ...QA, label: "QA", sub: "pruebas de humo", icon: "check", color: C.peach, w: 132, h: 44 }} hot={step.i === 1 && running} />}
        {strat === "shadow" && <Svc n={{ id: "sink", ...SINK, label: "Descartadas", sub: "respuestas de v2", icon: "trash", color: C.muted, w: 140, h: 44 }} hot={route.mode === "mirror"} />}

        {/* pods */}
        {pods.map((p) => (
          <Svc
            key={p.id}
            n={{ id: p.id, x: podX(p.slot), y: ROW[p.v], label: `v${p.v} · pod ${p.slot + 1}`, sub: sub(p), icon: "package", color: p.v === 1 ? V1 : V2, w: 108, h: 46 }}
            state={p.st === "creating" || p.st === "probing" ? "deploy" : p.v === 2 && p.st === "ready" && (bug === "search" || bug === "leak") && routed(p) ? "slow" : "ok"}
            dim={p.st === "draining"}
          />
        ))}
      </Scene>

      <div className="grid gap-3 @3xl:grid-cols-[1fr_1.15fr]">
        <div className="space-y-3">
          <Stepper steps={steps} i={step.i} fail={step.fail} />
          <Analysis v={verdict} auto={auto} />
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 @2xl:grid-cols-3">
            <Stat label="Capacidad lista" value={`${cap}/${N} pods`} tone={cap === 0 ? "bad" : cap < N ? "warn" : "good"} hint="Pods listos que reciben tráfico real" />
            <Stat label="Sin servicio" value={`${down.toFixed(1)} s`} tone={down > 0 ? "bad" : "good"} hint="Tiempo con cero pods atendiendo" />
            <Stat label="Usuarios afectados" value={`${hurt}/${USERS}`} tone={hurt === 0 ? "good" : hurt > 6 ? "bad" : "warn"} hint="Vieron un error, un 503 o una respuesta lenta" />
            <Stat label="Pods extra (pico)" value={`+${peak - N}`} tone={peak - N > 2 ? "warn" : "text"} hint="Costo de infraestructura adicional" />
            <Stat label="Rollback" value={rb === null ? "—" : rb === 0 ? "sin impacto" : `${rb.toFixed(1)} s`} tone={rb === null ? "text" : rb > 3 ? "warn" : "good"} />
            <Stat label="Duración" value={dur !== null ? `${dur.toFixed(1)} s` : running ? "en curso…" : "—"} tone="accent" hint="Tiempo comprimido: en producción cada paso dura minutos u horas" />
          </div>
          <Log lines={lines} title="Bitácora del despliegue" height="h-[178px]" empty="Elige una estrategia y un escenario, y pulsa «Desplegar v2»." />
        </div>
      </div>

      <AccessLog rows={accessLog} />

      <div className="grid gap-3 @3xl:grid-cols-3">
        <Spark
          title="Tráfico real a v2"
          data={hist}
          max={100}
          unit="%"
          series={[
            { k: "s", color: V2, label: "v2", area: true },
            { k: "cap", color: C.accent, label: "capacidad", dash: true },
          ]}
        />
        <Spark
          title="Errores"
          data={hist}
          max={Math.max(10, ...hist.map((p) => Math.max(p.e1 ?? 0, p.e2 ?? 0)))}
          limit={2}
          unit="%"
          series={[
            { k: "e1", color: V1, label: "v1" },
            { k: "e2", color: V2, label: "v2" },
          ]}
        />
        <Spark
          title="Latencia p95"
          data={hist}
          max={Math.max(400, ...hist.map((p) => Math.max(p.l1 ?? 0, p.l2 ?? 0)))}
          limit={300}
          unit=" ms"
          series={[
            { k: "l1", color: V1, label: "v1" },
            { k: "l2", color: V2, label: "v2" },
          ]}
        />
      </div>

      <div className="grid gap-3 @3xl:grid-cols-2">
        <Note tone={META[strat].tone} title={META[strat].label}>
          {META[strat].story}
          <span className="mt-1.5 block">
            <b className="text-ctp-text">Cuándo usarla:</b> {META[strat].when}
          </span>
        </Note>
        {strat === "ab" ? <Conversion c={conv} /> : <Lessons strat={strat} />}
      </div>

      <H>Casos reales</H>
      <Lead>Algunos de los incidentes más conocidos de la industria fueron, en el fondo, problemas de estrategia de despliegue. Pulsa «Reproducir» para ver una versión simplificada en el simulador.</Lead>
      <Cases
        onPlay={(c) => {
          setStrat(c.strat);
          setBug(c.bug);
          setAuto(c.auto);
          reset(c.strat);
        }}
      />

      <H>Comparación</H>
      <Compare current={strat} onPick={(s) => {
        setStrat(s);
        reset(s);
      }} />
      <Code {...yamlFor(strat, surge, unavail, PRESETS[preset])} />
    </div>
  );
}

// ── Piezas ───────────────────────────────────────────────────────────────

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[11px] font-semibold tracking-wide text-ctp-overlay1 uppercase">{label}</span>
      {children}
    </div>
  );
}

function Stepper({ steps, i, fail }: { steps: string[]; i: number; fail: boolean }) {
  return (
    <div className="rounded-2xl border border-[var(--win-line)] p-3">
      <p className="mb-2 text-[10.5px] font-semibold tracking-wide text-ctp-overlay1 uppercase">Plan del despliegue</p>
      <ol className="space-y-1">
        {steps.map((s, k) => {
          const last = k === steps.length - 1;
          const st = k < i || (k === i && last && !fail) ? "done" : k === i ? (fail ? "fail" : "run") : "todo";
          return (
            <li key={s} className={`flex items-center gap-2.5 rounded-lg px-2 py-1 text-[12.5px] transition-colors ${st === "run" ? "bg-accent/10 text-ctp-text" : st === "fail" ? "bg-ctp-red/10 text-ctp-text" : st === "done" ? "text-ctp-subtext1" : "text-ctp-overlay0"}`}>
              <span className={`grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-bold ${st === "done" ? "bg-ctp-green text-white" : st === "fail" ? "bg-ctp-red text-white" : st === "run" ? "bg-accent text-white" : "bg-fg/[0.07]"}`}>
                {st === "done" ? "✓" : st === "fail" ? "✗" : st === "run" ? <span className="size-2 animate-pulse rounded-full bg-white" /> : k + 1}
              </span>
              <span className={st === "run" ? "font-semibold" : undefined}>{s}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Analysis({ v, auto }: { v: Verdict | null; auto: boolean }) {
  if (!v)
    return (
      <div className="rounded-2xl border border-dashed border-[var(--win-line)] p-3 text-[12px] text-ctp-overlay1">
        <b className="text-ctp-subtext1">Análisis {auto ? "automático activado" : "apagado"}.</b> {auto ? "En cada paso se comparan los errores (máx. 2%) y la latencia p95 de v2 (máx. el doble de v1) y, si se pasan, se revierte solo." : "Se medirá igual, pero nadie detendrá el despliegue si v2 falla."}
      </div>
    );
  const prog = v.done ? 1 : 1 - v.left / v.total;
  const waitingSamples = !v.done && v.left === 0;
  return (
    <div className={`animate-fade rounded-2xl border p-3 ${v.done ? (v.ok ? "border-ctp-green/40 bg-ctp-green/5" : "border-ctp-red/40 bg-ctp-red/5") : "border-[var(--win-line)]"}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12.5px] font-semibold">Análisis · {v.label}</p>
        <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${v.done ? (v.ok ? "bg-ctp-green text-white" : "bg-ctp-red text-white") : "bg-fg/[0.07] text-ctp-subtext1"}`}>
          {v.done ? (v.ok ? "SANA" : "FALLA") : waitingSamples ? `esperando tráfico ${v.n2}/${MIN_SAMPLES}` : `${(v.left / 1000).toFixed(1)} s`}
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-fg/[0.07]">
        <div className="h-full rounded-full bg-accent transition-all duration-300" style={{ width: `${prog * 100}%` }} />
      </div>
      {v.done && (
        <div className="mt-2 grid grid-cols-3 gap-2 text-[11.5px]">
          <Metric label="Errores v2" value={pct(v.e2)} ok={(v.e2 ?? 0) <= 0.02} limit="≤ 2%" />
          <Metric label="p95 v2" value={v.p2 === null ? "—" : `${v.p2} ms`} ok={(v.p2 ?? 0) <= v.lim} limit={`≤ ${v.lim} ms`} />
          <Metric label="Peticiones v2" value={String(v.n2)} ok={v.n2 >= 20} limit={`v1 p95 ${v.p1 ?? "—"} ms`} />
        </div>
      )}
      {v.done && v.worst && (
        <p className="mt-2 text-[11.5px] text-ctp-subtext1">
          Endpoint más afectado: <b className="font-mono text-ctp-red">{v.worst.ep}</b> · {v.worst.what}
        </p>
      )}
    </div>
  );
}

function Metric({ label, value, ok, limit }: { label: string; value: string; ok: boolean; limit: string }) {
  return (
    <div className="rounded-lg bg-fg/[0.04] px-2 py-1.5">
      <p className="text-[10px] text-ctp-overlay1 uppercase">{label}</p>
      <p className={`text-[14px] font-semibold tabular-nums ${ok ? "text-ctp-green" : "text-ctp-red"}`}>{value}</p>
      <p className="text-[10px] text-ctp-overlay0">{limit}</p>
    </div>
  );
}

type Series = { k: keyof Point; color: string; label: string; area?: boolean; dash?: boolean };

function Spark({ title, data, series, max, limit, unit }: { title: string; data: Point[]; series: Series[]; max: number; limit?: number; unit: string }) {
  const W = 300;
  const Hh = 84;
  const x = (i: number) => ((i + 60 - data.length) / 59) * W;
  const y = (v: number) => Hh - 2 - (Math.min(v, max) / max) * (Hh - 8);
  const path = (k: keyof Point) => {
    let d = "";
    let pen = false;
    data.forEach((p, i) => {
      const v = p[k];
      if (v === null) {
        pen = false;
        return;
      }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const last = data[data.length - 1];
  return (
    <div className="rounded-2xl border border-[var(--win-line)] p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="truncate text-[10.5px] font-semibold tracking-wide text-ctp-overlay1 uppercase">{title}</p>
        <div className="flex shrink-0 gap-2">
          {series.map((s) => {
            const v = last?.[s.k];
            return (
              <span key={s.k} className="text-[11px] font-semibold tabular-nums" style={{ color: s.color }}>
                {s.label} {v === null || v === undefined ? "—" : `${Math.round(v)}${unit}`}
              </span>
            );
          })}
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${Hh}`} className="mt-1.5 block h-[84px] w-full" preserveAspectRatio="none" role="img" aria-label={title}>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={0} x2={W} y1={Hh * f} y2={Hh * f} stroke={tint(C.text, 6)} vectorEffect="non-scaling-stroke" />
        ))}
        {limit !== undefined && <line x1={0} x2={W} y1={y(limit)} y2={y(limit)} stroke={C.red} strokeDasharray="4 4" opacity={0.7} vectorEffect="non-scaling-stroke" />}
        {data.length > 1 &&
          series.map((s) => {
            const d = path(s.k);
            if (!d) return null;
            return (
              <g key={s.k}>
                {s.area && <path d={`${d}L${x(data.length - 1)} ${Hh}L${x(0)} ${Hh}Z`} fill={tint(s.color, 14)} />}
                <path d={d} fill="none" stroke={s.color} strokeWidth={1.8} strokeDasharray={s.dash ? "4 3" : undefined} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
              </g>
            );
          })}
      </svg>
      {limit !== undefined && (
        <p className="mt-1 text-[10.5px] text-ctp-overlay0">
          <span className="text-ctp-red">- - -</span> umbral del análisis: {limit}
          {unit}
        </p>
      )}
    </div>
  );
}

function Conversion({ c }: { c: { aV: number; aC: number; bV: number; bC: number } }) {
  const a = c.aV ? c.aC / c.aV : 0;
  const b = c.bV ? c.bC / c.bV : 0;
  const rows = [
    { k: "A", label: "Variante A (v1)", who: "8 usuarios normales", v: c.aV, r: a, color: V1 },
    { k: "B", label: "Variante B (v2)", who: "4 usuarios β", v: c.bV, r: b, color: V2 },
  ];
  return (
    <div className="space-y-2 rounded-2xl border border-[var(--win-line)] p-3">
      <p className="text-[10.5px] font-semibold tracking-wide text-ctp-overlay1 uppercase">Experimento · tasa de conversión</p>
      {rows.map((r) => (
        <div key={r.k} className="flex items-center gap-2">
          <span className="w-28 text-[12px] font-semibold" style={{ color: r.color }}>
            {r.label}
          </span>
          <div className="h-3 flex-1 overflow-hidden rounded-full bg-fg/[0.07]">
            <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.min(100, r.r * 250)}%`, background: r.color }} />
          </div>
          <span className="w-28 text-right text-[11.5px] text-ctp-subtext1 tabular-nums">
            {pct(r.v ? r.r : null)} · {r.v} visitas
          </span>
        </div>
      ))}
      <p className="text-[11.5px] leading-relaxed text-ctp-overlay1">
        Se compara una <b>métrica de negocio</b>, no solo la salud técnica. Si v2 es lenta o falla, su conversión cae aunque el diseño sea mejor. En la vida real se necesitan miles de visitas para que la diferencia sea estadísticamente significativa.
      </p>
    </div>
  );
}

function Release({ bug }: { bug: Bug }) {
  const sc = SCEN[bug];
  const commits = ["fix(carrito): redondeo de cupones de descuento", sc.change, "chore(deps): express 4.19 → 4.21"];
  return (
    <div className="grid gap-3 rounded-2xl border border-[var(--win-line)] p-3 @3xl:grid-cols-[1fr_1.1fr]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Icon name="tag" className="size-4 text-accent" />
          <p className="text-[13px] font-semibold">
            tienda-api <span style={{ color: V1 }}>2.3.1</span> → <span style={{ color: V2 }}>2.4.0</span>
          </p>
          <span className="rounded-full bg-fg/[0.06] px-2 py-0.5 text-[10.5px] text-ctp-subtext1">CI ✓ 412 pruebas · revisado por 2</span>
        </div>
        <ul className="mt-1.5 space-y-0.5 font-mono text-[11px] text-ctp-subtext1">
          {commits.map((c, i) => (
            <li key={c} className={i === 1 ? "font-semibold text-ctp-text" : undefined}>
              <span className="text-ctp-overlay0">{["a3f9c21", "7be04d8", "e12c6aa"][i]}</span> {c}
            </li>
          ))}
        </ul>
      </div>
      <div key={bug} className="animate-fade rounded-xl border-l-[3px] bg-fg/[0.04] px-3 py-2 text-[12px] leading-relaxed text-ctp-subtext1" style={{ borderColor: sc.color }}>
        <p className="font-semibold text-ctp-text">{bug === "none" ? "Escenario: release sana" : `Defecto oculto: ${sc.label.toLowerCase()}`}</p>
        {sc.detail} {bug !== "none" && <span className="text-ctp-overlay1">Las pruebas unitarias pasaron: el defecto solo aparece con datos o carga de producción.</span>}
      </div>
    </div>
  );
}

function AccessLog({ rows }: { rows: Access[] }) {
  return (
    <div className="overflow-hidden rounded-xl bg-ctp-crust/70">
      <p className="flex justify-between border-b border-fg/5 px-3 py-1.5 text-[10.5px] font-semibold tracking-wide text-ctp-overlay1 uppercase">
        <span>Log de acceso del balanceador</span>
        <span className="normal-case">cada punto animado ≈ {BATCH} peticiones · ~65 req/s</span>
      </p>
      <div className="h-[150px] overflow-hidden px-3 py-1.5 font-mono text-[11px] leading-[17px]">
        {rows.length === 0 && <p className="text-ctp-overlay0">Esperando tráfico…</p>}
        {rows.map((r) => (
          <p key={r.id} className="animate-fade flex gap-3 whitespace-nowrap">
            <span className="text-ctp-overlay0">{r.t}</span>
            <span className="w-44 shrink-0 text-ctp-subtext1">{r.ep}</span>
            <span className={`w-8 shrink-0 font-semibold ${r.code >= 500 ? "text-ctp-red" : "text-ctp-green"}`}>{r.code}</span>
            <span className="w-12 shrink-0" style={{ color: r.v === "2.4.0" ? V2 : r.v === "2.3.1" ? V1 : undefined }}>
              {r.v}
            </span>
            <span className={`w-16 shrink-0 text-right ${r.ms > 600 ? "text-ctp-yellow" : "text-ctp-overlay1"}`}>{r.ms} ms</span>
            <span className="truncate text-ctp-overlay1">{r.who}</span>
          </p>
        ))}
      </div>
    </div>
  );
}

type Case = { who: string; when: string; what: string; lesson: string; strat: Strat; bug: Bug; auto: boolean; play: string; color: string };
const CASES: Case[] = [
  {
    who: "Knight Capital",
    when: "1 de agosto de 2012",
    what: "El código nuevo se copió a mano en 7 de 8 servidores. El octavo, con código viejo, interpretó un flag reutilizado como la orden de activar una función retirada y lanzó millones de órdenes de bolsa: unos 440 millones de dólares perdidos en 45 minutos.",
    lesson: "Despliegues automatizados e idénticos, nada de versiones mezcladas por accidente, y un rollback que no dependa de personas.",
    strat: "rolling",
    bug: "pay",
    auto: false,
    play: "Versiones mezcladas y nadie vigilando",
    color: C.red,
  },
  {
    who: "Cloudflare",
    when: "2 de julio de 2019",
    what: "Una regla nueva del firewall de aplicaciones con una expresión regular costosa llevó la CPU al 100% en todos sus servidores del mundo a la vez. Durante unos 27 minutos muchos sitios respondieron con errores 502.",
    lesson: "Las reglas se publicaban globalmente en segundos, sin etapas. Después del incidente adoptaron despliegues escalonados también para la configuración.",
    strat: "bluegreen",
    bug: "search",
    auto: false,
    play: "Todo el tráfico de golpe, sin análisis",
    color: C.peach,
  },
  {
    who: "CrowdStrike",
    when: "19 de julio de 2024",
    what: "Una actualización de contenido del sensor Falcon llegó a todos los equipos Windows de sus clientes casi a la vez. Cerca de 8,5 millones de equipos quedaron en pantalla azul: aerolíneas, bancos y hospitales detenidos.",
    lesson: "La actualización no pasó por anillos de despliegue. Después anunciaron despliegues escalonados tipo canary y más control para los clientes.",
    strat: "canary",
    bug: "pay",
    auto: true,
    play: "Cómo habría sido con canary",
    color: C.yellow,
  },
  {
    who: "Netflix y Google · Kayenta",
    when: "2018",
    what: "Netflix publicó junto con Google Kayenta, su sistema de análisis automático de canaries: compara las métricas del canary contra una línea base y decide promover o revertir sin intervención humana.",
    lesson: "Con miles de despliegues al día, nadie puede mirar gráficas en cada uno: el análisis automático es lo que hace seguro desplegar seguido.",
    strat: "canary",
    bug: "leak",
    auto: true,
    play: "Canary con análisis contra una fuga lenta",
    color: C.green,
  },
];

function Cases({ onPlay }: { onPlay: (c: Case) => void }) {
  return (
    <div className="grid gap-3 @3xl:grid-cols-2">
      {CASES.map((c) => (
        <div key={c.who} className="flex flex-col gap-2 rounded-2xl border border-[var(--win-line)] p-3.5 transition hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-[13.5px] font-semibold" style={{ color: c.color }}>
              {c.who}
            </p>
            <span className="text-[11px] text-ctp-overlay1">{c.when}</span>
          </div>
          <p className="text-[12.5px] leading-relaxed text-ctp-subtext1">{c.what}</p>
          <p className="text-[12px] leading-relaxed text-ctp-subtext1">
            <b className="text-ctp-text">Lección:</b> {c.lesson}
          </p>
          <div className="mt-auto flex items-center gap-2 pt-1">
            <Btn icon="play" onClick={() => onPlay(c)}>
              Reproducir
            </Btn>
            <span className="text-[11.5px] text-ctp-overlay1">
              {META[c.strat].label} · {SCEN[c.bug].label} · análisis {c.auto ? "activo" : "apagado"} — {c.play}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

function Lessons({ strat }: { strat: Strat }) {
  const tips: Record<Strat, string[]> = {
    recreate: ["Con «Error 500 al pagar», el rollback también corta el servicio: hay que recrear los pods de 2.3.1.", "Mira «Sin servicio»: es el precio de su simplicidad. Por eso solo se usa en entornos internos o tareas batch."],
    rolling: ["Prueba maxSurge=0 y maxUnavailable=1: no gasta pods extra, pero baja la capacidad (útil si el clúster está justo de recursos).", "Con «Error 500 al pagar» y sin análisis, cada lote expone a más clientes que intentan pagar."],
    bluegreen: ["Con «Error 500 al pagar», la prueba de humo «dirección sin código postal» lo detecta antes de que llegue a un cliente.", "Con «Búsqueda lenta» o «Fuga de memoria», las pruebas pasan: solo se nota con carga real. Observa el rollback instantáneo."],
    canary: ["Con «Error 500 al pagar» solo fallan los pagos que cayeron en el porcentaje del canary.", "La «Fuga de memoria» pasa los primeros pasos y explota después: por eso los canary reales pausan minutos u horas en cada paso."],
    ab: ["En la release sana, la variante B (Apple Pay) convierte más y se lanza a todos.", "Con «Búsqueda lenta», B pierde: la velocidad también es parte del producto."],
    shadow: ["Con cualquier escenario, los clientes no se enteran: las respuestas de 2.4.0 van a «Descartadas».", "En la vida real, POST /api/pagar en sombra debe usar un proveedor de pagos de prueba: si no, ¡cobrarías dos veces!"],
  };

  return (
    <div className="space-y-1.5 rounded-2xl border border-[var(--win-line)] p-3">
      <p className="text-[10.5px] font-semibold tracking-wide text-ctp-overlay1 uppercase">Experimenta</p>
      {tips[strat].map((t) => (
        <p key={t} className="flex gap-2 text-[12.5px] leading-relaxed text-ctp-subtext1">
          <Icon name="sparkle" className="mt-0.5 size-3.5 shrink-0 text-accent" />
          {t}
        </p>
      ))}
    </div>
  );
}

const COMPARE: Record<Strat, [string, string, string, string, string]> = {
  recreate: ["Sí", "Lento (recrear v1)", "Ninguno", "100% de golpe", "Muy baja"],
  rolling: ["No", "Gradual (rollout undo)", "+maxSurge pods", "Creciente: 25 → 100%", "Baja (nativo)"],
  bluegreen: ["No", "Instantáneo", "×2 durante el cambio", "100% tras el cambio", "Media"],
  canary: ["No", "Instantáneo (peso 0)", "+1 a +4 pods", "Solo el % del paso", "Alta (mesh + análisis)"],
  ab: ["No", "Instantáneo", "+1 pod", "Solo el segmento", "Alta (enrutado por usuario)"],
  shadow: ["No", "No hace falta", "+pods y carga ×2", "Ninguna", "Alta (efectos secundarios)"],
};

function Compare({ current, onPick }: { current: Strat; onPick: (s: Strat) => void }) {
  const head = ["Estrategia", "Corte", "Rollback", "Costo extra", "Exposición a un bug", "Complejidad"];
  const tone = (col: number, v: string) => {
    if (col === 0) return v === "Sí" ? "text-ctp-red" : "text-ctp-green";
    if (col === 1) return v.startsWith("Instant") || v.startsWith("No hace") ? "text-ctp-green" : v.startsWith("Lento") ? "text-ctp-red" : "text-ctp-yellow";
    if (col === 3) return v === "Ninguna" || v.startsWith("Solo") ? "text-ctp-green" : v.startsWith("100") ? "text-ctp-red" : "text-ctp-yellow";
    return "text-ctp-subtext1";
  };
  return (
    <div className="overflow-x-auto rounded-2xl border border-[var(--win-line)]">
      <table className="w-full min-w-[640px] text-left text-[12px]">
        <thead>
          <tr className="border-b border-[var(--win-line)] text-[10.5px] tracking-wide text-ctp-overlay1 uppercase">
            {head.map((h) => (
              <th key={h} className="px-3 py-2 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ORDER.map((s) => (
            <tr key={s} onClick={() => onPick(s)} className={`cursor-pointer border-b border-fg/5 transition-colors last:border-0 ${s === current ? "bg-accent/10" : "hover:bg-fg/[0.03]"}`}>
              <td className={`px-3 py-2 font-semibold ${s === current ? "text-accent" : "text-ctp-text"}`}>{META[s].label}</td>
              {COMPARE[s].map((v, i) => (
                <td key={i} className={`px-3 py-2 ${tone(i, v)}`}>
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ExpandContract() {
  const steps = [
    { n: 1, t: "Expandir", c: V1, code: "ALTER TABLE clientes\n  ADD COLUMN correo TEXT;", d: "Se agrega lo nuevo sin quitar nada. v1 sigue funcionando igual." },
    { n: 2, t: "Migrar", c: C.peach, code: "-- v2 escribe en email y correo\nUPDATE clientes SET correo = email;", d: "Se despliega v2, que escribe en ambas columnas, y se copian los datos viejos." },
    { n: 3, t: "Contraer", c: V2, code: "ALTER TABLE clientes\n  DROP COLUMN email;", d: "Cuando ya no queda ningún pod v1, se borra lo viejo en otro despliegue." },
  ];
  return (
    <div className="grid gap-3 @3xl:grid-cols-3">
      {steps.map((s, i) => (
        <div key={s.n} className="relative space-y-2 rounded-2xl border border-[var(--win-line)] p-3 lrn-in" style={{ animationDelay: `${i * 120}ms` }}>
          <div className="flex items-center gap-2">
            <span className="grid size-6 place-items-center rounded-full text-[11px] font-bold text-white" style={{ background: s.c }}>
              {s.n}
            </span>
            <p className="text-[13px] font-semibold">{s.t}</p>
          </div>
          <pre className="overflow-x-auto rounded-lg bg-ctp-crust/70 p-2 font-mono text-[11px] leading-relaxed text-ctp-subtext1">{s.code}</pre>
          <p className="text-[12px] leading-relaxed text-ctp-subtext1">{s.d}</p>
        </div>
      ))}
    </div>
  );
}

function yamlFor(s: Strat, surge: number, unavail: number, steps: number[]): { lang: string; code: string } {
  switch (s) {
    case "recreate":
      return {
        lang: "Kubernetes · Deployment con Recreate",
        code: `apiVersion: apps/v1
kind: Deployment
metadata: { name: tienda }
spec:
  replicas: 4
  strategy:
    type: Recreate          # apaga todo v1 y luego crea v2
  template:
    spec:
      containers:
        - name: tienda
          image: tienda-api:2.4.0`,
      };
    case "rolling":
      return {
        lang: "Kubernetes · RollingUpdate",
        code: `apiVersion: apps/v1
kind: Deployment
metadata: { name: tienda }
spec:
  replicas: 4
  minReadySeconds: 10
  progressDeadlineSeconds: 300   # si no avanza, se marca como fallido
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: ${surge}          # pods extra permitidos (máx. ${N + surge})
      maxUnavailable: ${unavail}    # pods que pueden faltar (mín. ${N - unavail} listos)
  template:
    spec:
      containers:
        - name: tienda
          image: tienda-api:2.4.0

# volver atrás:  kubectl rollout undo deployment/tienda`,
      };
    case "bluegreen":
      return {
        lang: "Kubernetes · Blue/Green con el selector del Service",
        code: `# Dos Deployments iguales: tienda-blue (1.0) y tienda-green (2.0)
apiVersion: v1
kind: Service
metadata: { name: tienda }
spec:
  selector:
    app: tienda
    color: green        # antes: blue. Cambiarlo mueve el 100% del tráfico
  ports:
    - port: 80
      targetPort: 8080

# volver atrás: color: blue (instantáneo, el entorno azul sigue encendido)`,
      };
    case "canary":
      return {
        lang: "Argo Rollouts · canary con análisis",
        code: `apiVersion: argoproj.io/v1alpha1
kind: Rollout
metadata: { name: tienda }
spec:
  replicas: 4
  strategy:
    canary:
      analysis:
        templates: [{ templateName: salud-v2 }]
      steps:
${steps.map((w) => (w < 100 ? `        - setWeight: ${w}\n        - pause: { duration: 5m }` : `        - setWeight: ${w}`)).join("\n")}
---
apiVersion: argoproj.io/v1alpha1
kind: AnalysisTemplate
metadata: { name: salud-v2 }
spec:
  metrics:
    - name: tasa-errores
      interval: 1m
      failureLimit: 1            # una falla → rollback automático
      successCondition: result[0] < 0.02
      provider:
        prometheus:
          query: |
            sum(rate(http_requests_total{version="v2",code=~"5.."}[1m]))
            / sum(rate(http_requests_total{version="v2"}[1m]))`,
      };
    case "ab":
      return {
        lang: "Istio · enrutado por cabecera (A/B)",
        code: `apiVersion: networking.istio.io/v1
kind: VirtualService
metadata: { name: tienda }
spec:
  hosts: [tienda]
  http:
    - match:
        - headers:
            x-grupo: { exact: beta }    # usuarios del experimento
      route:
        - destination: { host: tienda, subset: v2 }
    - route:                            # todos los demás
        - destination: { host: tienda, subset: v1 }`,
      };
    case "shadow":
      return {
        lang: "Istio · tráfico espejo (shadow)",
        code: `apiVersion: networking.istio.io/v1
kind: VirtualService
metadata: { name: tienda }
spec:
  hosts: [tienda]
  http:
    - route:
        - destination: { host: tienda, subset: v1 }
          weight: 100                   # los usuarios solo ven v1
      mirror: { host: tienda, subset: v2 }
      mirrorPercentage: { value: 100.0 } # copia; la respuesta se descarta`,
      };
  }
}

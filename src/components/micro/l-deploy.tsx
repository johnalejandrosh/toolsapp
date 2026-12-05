"use client";

import { useContext, useEffect, useRef, useState } from "react";
import { C, Code, H, Idea, Lead, Log, Note, Packets, Scene, SpeedCtx, Stat, tint, useFlow, useLog, useLoop, type NodeMap } from "./kit";

/** Lección 8: contenedores y autoescalado. */

export function LessonDeploy() {
  return (
    <div className="space-y-4">
      <Lead>
        Cada servicio se empaqueta en una <b className="text-ctp-text">imagen de contenedor</b> (Docker) con todo lo que necesita. Un <b className="text-ctp-text">orquestador</b> (Kubernetes) decide en qué máquina corre cada copia (pod), reinicia las que fallan, escala según la carga y cambia versiones sin cortar el servicio.
      </Lead>
      <Autoscale />
      <Note tone="good" title="¿Y cómo se publica una versión nueva sin cortar el servicio?">
        Eso tiene su propia lección: la siguiente, «Estrategias de despliegue», simula Recreate, Rolling, Blue/Green, Canary, A/B y Shadow paso a paso.
      </Note>
      <H>Las piezas</H>
      <div className="grid gap-3 @3xl:grid-cols-2">
        <Idea icon="package" title="Un pipeline por servicio">
          Cada servicio tiene su repositorio o carpeta, sus pruebas y su CI/CD: compila la imagen, la prueba y la despliega sin esperar a nadie.
        </Idea>
        <Idea icon="gear" title="Configuración fuera del código">
          La misma imagen corre en pruebas y producción; cambian las variables de entorno y los secretos (12-factor app).
        </Idea>
        <Idea icon="nodes" title="Service mesh">
          Istio o Linkerd agregan un proxy junto a cada pod: mTLS, reintentos, métricas y canary sin tocar el código.
        </Idea>
        <Idea icon="shield" title="Contratos versionados">
          Despliegas solo, pero los demás dependen de tu API: cambios compatibles hacia atrás y versiones (/v2) cuando no queda otra.
        </Idea>
      </div>
      <Code
        lang="Kubernetes · autoescalado"
        code={`apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata: { name: catalogo }
spec:
  scaleTargetRef: { kind: Deployment, name: catalogo }
  minReplicas: 1
  maxReplicas: 6
  metrics:
    - type: Resource
      resource: { name: cpu, target: { type: Utilization, averageUtilization: 70 } }`}
      />
    </div>
  );
}

// ── Autoescalado ─────────────────────────────────────────────────────────

const SVCS = [
  { id: "cat", label: "catálogo", color: "#8b5cf6", share: 0.6 },
  { id: "pag", label: "pagos", color: "#f59e0b", share: 0.25 },
  { id: "usr", label: "usuarios", color: "#0ea5e9", share: 0.15 },
] as const;
type SvcId = (typeof SVCS)[number]["id"];
type Pod = { id: string; svc: SvcId; st: "pending" | "ready" };
const MAXP = 6;
const NODE_X = [205, 395, 585];

function Autoscale() {
  const [traffic, setTraffic] = useState(3);
  const [pods, setPods] = useState<Pod[]>(() => SVCS.map((s, i) => ({ id: `${s.id}-${i}`, svc: s.id, st: "ready" as const })));
  const seq = useRef(10);
  const speed = useContext(SpeedCtx);
  const [lines, log] = useLog(30);
  const [flow, pkts] = useFlow();

  const load = (s: SvcId, t = traffic) => t * SVCS.find((x) => x.id === s)!.share * 0.55;
  const readyIn = (ps: Pod[], s: SvcId) => ps.filter((p) => p.svc === s && p.st === "ready").length;
  const countIn = (ps: Pod[], s: SvcId) => ps.filter((p) => p.svc === s).length;
  const utilIn = (ps: Pod[], s: SvcId, t = traffic) => Math.min(1.5, load(s, t) / Math.max(1, readyIn(ps, s)));
  const count = (s: SvcId) => countIn(pods, s);
  const util = (s: SvcId) => utilIn(pods, s);

  // HPA: revisa la CPU periódicamente y ajusta réplicas
  const live = useRef({ pods, traffic });
  useEffect(() => {
    live.current = { pods, traffic };
  });
  useEffect(() => {
    const h = setInterval(() => {
      const { pods: ps0, traffic: t } = live.current;
      for (const s of SVCS) {
        const u = utilIn(ps0, s.id, t);
        const n = countIn(ps0, s.id);
        const ready = readyIn(ps0, s.id);
        if (u > 0.8 && n < MAXP && n === ready) {
          const id = `${s.id}-${++seq.current}`;
          setPods((ps) => [...ps, { id, svc: s.id, st: "pending" }]);
          log(`HPA: ${s.label} al ${Math.round(u * 100)}% de CPU → +1 réplica (${n + 1})`, "accent");
          setTimeout(() => setPods((ps) => ps.map((p) => (p.id === id ? { ...p, st: "ready" } : p))), 1100 / speed);
          return;
        }
        if (u < 0.35 && n > 1 && n === ready) {
          setPods((ps) => {
            const last = [...ps].reverse().find((p) => p.svc === s.id)!;
            return ps.filter((p) => p !== last);
          });
          log(`HPA: ${s.label} al ${Math.round(u * 100)}% → −1 réplica (${n - 1})`, "dim");
          return;
        }
      }
    }, 1300 / speed);
    return () => clearInterval(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speed]);

  // posición de cada pod: se reparten entre los 3 nodos
  const at: NodeMap = { ing: { x: 70, y: 150 } };
  pods.forEach((p, k) => {
    const node = k % 3;
    const slot = Math.floor(k / 3);
    at[p.id] = { x: NODE_X[node] - 38 + (slot % 2) * 76, y: 92 + Math.floor(slot / 2) * 46 };
  });

  useLoop(flow, "traffic", async (f) => {
    const r = Math.random();
    const s = r < 0.6 ? "cat" : r < 0.85 ? "pag" : "usr";
    const cands = pods.filter((p) => p.svc === s && p.st === "ready");
    if (cands.length) f.fire("ing", cands[Math.floor(Math.random() * cands.length)].id, { ms: 650, r: 3.5, color: SVCS.find((x) => x.id === s)!.color });
    await f.sleep(1100 / traffic);
  });

  const total = pods.length;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--win-line)] px-3.5 py-2.5">
        <span className="text-[12.5px] font-semibold">Tráfico</span>
        <input type="range" min={1} max={10} value={traffic} onChange={(e) => setTraffic(+e.target.value)} className="w-56 accent-[var(--color-accent)]" aria-label="Tráfico" />
        <span className="text-[12.5px] font-semibold text-accent tabular-nums">{traffic * 120} req/s</span>
        <span className="text-[11.5px] text-ctp-overlay1">Sube el tráfico y mira cómo Kubernetes agrega réplicas; bájalo y las quita.</span>
      </div>
      <Scene w={760} h={290} label="Clúster de Kubernetes con autoescalado">
        {NODE_X.map((x, i) => (
          <g key={x}>
            <rect x={x - 88} y={30} width={176} height={240} rx={16} fill={tint(C.text, 3)} stroke={tint(C.text, 15)} />
            <text x={x - 74} y={52} fontSize={10.5} fontWeight={650} fill={C.muted}>
              nodo-{i + 1} · 4 vCPU
            </text>
          </g>
        ))}
        <g>
          <circle cx={70} cy={150} r={26} fill={tint(C.accent, 14)} stroke={C.accent} />
          <text x={70} y={154} fontSize={10} textAnchor="middle" fontWeight={700} fill={C.accent}>
            Ingress
          </text>
        </g>
        <Packets pkts={pkts} at={at} />
        {pods.map((p) => {
          const s = SVCS.find((x) => x.id === p.svc)!;
          const q = at[p.id];
          return (
            <g key={p.id} style={{ transform: `translate(${q.x}px, ${q.y}px)`, transition: "transform .6s cubic-bezier(.16,1,.3,1)" }} className="lrn-in">
              <rect x={-34} y={-17} width={68} height={34} rx={9} fill={p.st === "ready" ? tint(s.color, 18) : C.card} stroke={s.color} strokeDasharray={p.st === "pending" ? "4 3" : undefined} strokeWidth={1.4} />
              <text y={-1} fontSize={10} textAnchor="middle" fontWeight={650} fill={s.color}>
                {s.label}
              </text>
              <text y={11} fontSize={8.5} textAnchor="middle" fill={C.muted}>
                {p.st === "pending" ? "arrancando…" : `pod ${p.id.split("-")[1]}`}
              </text>
            </g>
          );
        })}
      </Scene>
      <div className="grid gap-3 @3xl:grid-cols-[1fr_1fr]">
        <div className="space-y-2 rounded-2xl border border-[var(--win-line)] p-3">
          {SVCS.map((s) => {
            const u = util(s.id);
            return (
              <div key={s.id} className="flex items-center gap-2">
                <span className="w-20 text-[12px] font-semibold" style={{ color: s.color }}>
                  {s.label}
                </span>
                <div className="relative h-3 flex-1 overflow-hidden rounded-full bg-fg/[0.07]">
                  <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.min(100, u * 100)}%`, background: u > 0.8 ? C.red : u > 0.6 ? C.yellow : C.green }} />
                  <div className="absolute inset-y-0 w-px bg-fg/40" style={{ left: "70%" }} title="objetivo 70%" />
                </div>
                <span className="w-24 text-right text-[11.5px] text-ctp-overlay1 tabular-nums">
                  {Math.round(u * 100)}% · {count(s.id)} pod{count(s.id) > 1 ? "s" : ""}
                </span>
              </div>
            );
          })}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <Stat label="Pods" value={total} />
            <Stat label="Costo aprox." value={`$${(total * 0.048).toFixed(2)}/h`} tone={total > 8 ? "warn" : "text"} />
          </div>
        </div>
        <Log lines={lines} title="Eventos del autoescalador" height="h-[150px]" empty="Sube el tráfico…" />
      </div>
    </div>
  );
}

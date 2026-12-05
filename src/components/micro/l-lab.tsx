"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icons";
import { C, Chips, Lead, Note, Packets, Scene, Stat, Svc, tint, Toggle, useFlow, useLoop, once, Wire, type Flow, type NodeMap } from "./kit";
import { REPLICA_COST, simulate, TEMPLATES, type Chaos, type Design, type Hop, type Result, type Template } from "./lab-model";

/** Lección 10: laboratorio — diseña una arquitectura y ponla a prueba. */

const freshDesign = (t: Template): Design => ({ gateway: true, broker: false, breaker: false, cache: false, replicas: Object.fromEntries(t.svcs.map((s) => [s.id, 1])) });

export function LessonLab() {
  const [tid, setTid] = useState(TEMPLATES[0].id);
  const t = TEMPLATES.find((x) => x.id === tid)!;
  const [design, setDesign] = useState<Design>(() => freshDesign(TEMPLATES[0]));
  const [chaos, setChaos] = useState<Chaos>({ traffic: 3, down: [], slow: [] });
  const [flow, pkts] = useFlow();
  const r = simulate(t, design, chaos);

  const pickTemplate = (id: string) => {
    const nt = TEMPLATES.find((x) => x.id === id)!;
    setTid(id);
    setDesign(freshDesign(nt));
    setChaos((c) => ({ ...c, down: [], slow: [] }));
  };
  const setD = <K extends keyof Design>(k: K, v: Design[K]) => setDesign((d) => ({ ...d, [k]: v }));
  const rep = (id: string, delta: number) => setDesign((d) => ({ ...d, replicas: { ...d.replicas, [id]: Math.max(1, Math.min(6, (d.replicas[id] ?? 1) + delta)) } }));
  const flip = (k: "down" | "slow", id: string) =>
    setChaos((c) => {
      const other = k === "down" ? "slow" : "down";
      const has = c[k].includes(id);
      return { ...c, [k]: has ? c[k].filter((x) => x !== id) : [...c[k], id], [other]: c[other].filter((x) => x !== id) };
    });

  // posiciones
  const at: NodeMap = { clientes: { x: 70, y: 178 }, gw: { x: 205, y: 178 }, broker: t.broker };
  for (const s of t.svcs) at[s.id] = { x: s.x, y: s.y };
  const src = (h: Hop) => (h.from === "gw" ? (design.gateway ? "gw" : "clientes") : h.from);

  // Animación: recorridos de usuario elegidos según su peso
  const journey = async (f: Flow) => {
    let x = Math.random();
    const j = t.journeys.find((jj) => (x -= jj.share) < 0) ?? t.journeys[0];
    if (design.gateway) await f.send("clientes", "gw", { ms: 380, r: 4 });
    let failed = false;
    for (const h of j.hops) {
      const s = r.svcs[h.to];
      const color = t.svcs.find((y) => y.id === h.to)!.color;
      if (h.async && design.broker) {
        f.fire(src(h), "broker", { ms: 380, r: 3.5, color });
        void once(async () => {
          await f.sleep(400);
          await f.send("broker", h.to, { ms: 420, r: 3.5, color, until: s.err > 0.5 ? 0.6 : 1 });
        });
        continue;
      }
      const bad = Math.random() < s.err;
      await f.send(src(h), h.to, { ms: chaos.slow.includes(h.to) && !design.breaker ? 1400 : 380, r: 4, color, until: bad ? 0.8 : 1 });
      if (bad) {
        f.ping(h.to, h.optional && design.breaker ? C.yellow : C.red);
        if (!(h.optional && design.breaker)) {
          failed = true;
          break;
        }
      }
    }
    const first = j.hops[0].to;
    if (design.gateway) await f.send(first, "gw", { ms: 340, r: 3.5, color: failed ? C.red : C.green });
    await f.send(design.gateway ? "gw" : first, "clientes", { ms: 360, r: 3.5, color: failed ? C.red : C.green });
  };

  useLoop(flow, tid, async (f) => {
    void once(() => journey(f));
    await f.sleep(Math.max(140, 900 / chaos.traffic));
  });

  // Retos
  const optionalIds = new Set(t.journeys.flatMap((j) => j.hops.filter((h) => h.optional).map((h) => h.to)));
  const challenges = [
    { title: "Black Friday", goal: "≥ 800 req/s con menos de 1% de errores y p95 < 600 ms", ok: chaos.traffic >= 8 && r.errorRate < 0.01 && r.p95 < 600 },
    { title: "Que falle lo opcional", goal: `Con ${[...optionalIds].map((id) => t.svcs.find((s) => s.id === id)!.label).join(" o ")} caído, menos de 1% de errores`, ok: chaos.down.some((id) => optionalIds.has(id)) && r.errorRate < 0.01 },
    { title: "Sin cascadas", goal: "Un servicio lento sin que nadie más se bloquee y menos de 25% de errores", ok: chaos.slow.length > 0 && !Object.values(r.svcs).some((s) => s.blocked) && r.errorRate < 0.25 },
    { title: "Eficiente", goal: "≥ 500 req/s, todo bajo 80% de CPU y costo < $400/mes", ok: chaos.traffic >= 5 && Object.values(r.svcs).every((s) => s.failing || s.util < 0.8) && r.cost < 400 },
  ];

  return (
    <div className="space-y-4">
      <Lead>
        Ahora diseñas tú. Elige un sistema, toma decisiones de arquitectura y ponlo a prueba con tráfico y fallas. Las métricas se calculan con un modelo de colas sencillo: cuanto más cerca del 100% de CPU, más se dispara la latencia. Intenta cumplir los <b className="text-ctp-text">retos</b> con el menor costo.
      </Lead>

      <Chips value={tid} onChange={pickTemplate} options={TEMPLATES.map((x) => ({ id: x.id, label: x.label }))} />

      <div className="flex flex-wrap items-center gap-2">
        <Toggle on={design.gateway} onChange={(v) => setD("gateway", v)}>
          API Gateway
        </Toggle>
        <Toggle on={design.broker} onChange={(v) => setD("broker", v)}>
          Broker de eventos
        </Toggle>
        <Toggle on={design.breaker} onChange={(v) => setD("breaker", v)}>
          Circuit breakers
        </Toggle>
        <Toggle on={design.cache} onChange={(v) => setD("cache", v)}>
          Caché
        </Toggle>
        <div className="ml-auto flex items-center gap-2 rounded-lg bg-fg/[0.05] px-3 py-1.5">
          <span className="text-[12px] font-semibold">Tráfico</span>
          <input type="range" min={1} max={10} value={chaos.traffic} onChange={(e) => setChaos((c) => ({ ...c, traffic: +e.target.value }))} className="w-32 accent-[var(--color-accent)]" aria-label="Tráfico" />
          <span className="w-16 text-[12px] font-semibold text-accent tabular-nums">{r.rps} req/s</span>
        </div>
      </div>

      <Scene w={820} h={360} label={`Arquitectura: ${t.label}`}>
        {design.gateway && <Wire a={at.clientes} b={at.gw} />}
        {t.journeys.flatMap((j) =>
          j.hops.map((h, i) => {
            const viaBroker = h.async && design.broker;
            const col = t.svcs.find((s) => s.id === h.to)!.color;
            return viaBroker ? (
              <g key={`${j.id}${i}`}>
                <Wire a={at[src(h)]} b={at.broker} color={tint(C.accent, 35)} />
                <Wire a={at.broker} b={at[h.to]} color={tint(col, 45)} dash />
              </g>
            ) : (
              <Wire key={`${j.id}${i}`} a={at[src(h)]} b={at[h.to]} color={tint(col, 35)} bend={h.from === "gw" ? 0 : 18} dash={h.async} />
            );
          }),
        )}
        <Packets pkts={pkts} at={at} />
        <Svc n={{ id: "clientes", ...at.clientes, label: "Clientes", sub: `${r.rps} req/s`, icon: "globe", color: C.blue, w: 116 }} />
        <g style={{ opacity: design.gateway ? 1 : 0, transition: "opacity .4s" }}>
          <Svc n={{ id: "gw", ...at.gw, label: "Gateway", sub: design.cache ? "con caché" : "auth · rutas", icon: "route", color: C.accent, w: 120 }} />
        </g>
        <g style={{ opacity: design.broker ? 1 : 0, transition: "opacity .4s" }}>
          <Svc n={{ id: "broker", ...t.broker, label: "Broker", sub: r.queued ? "mensajes en cola" : "eventos", icon: "inbox", color: C.accent, w: 120 }} hot={r.queued} />
        </g>
        {t.svcs.map((s) => {
          const o = r.svcs[s.id];
          const n = design.replicas[s.id] ?? 1;
          const st = chaos.down.includes(s.id) ? "down" : chaos.slow.includes(s.id) || o.util > 1 || o.blocked ? "slow" : "ok";
          return (
            <Svc
              key={s.id}
              n={{ id: s.id, x: s.x, y: s.y, label: s.label, icon: s.icon, color: s.color, w: 148 }}
              state={st}
              count={n}
              hot={o.util > 0.8 && st === "ok"}
              badge={chaos.down.includes(s.id) ? "caído" : o.blocked ? "bloqueado" : `CPU ${Math.round(Math.min(o.util, 9.99) * 100)}%`}
              badgeColor={chaos.down.includes(s.id) || o.blocked || o.util > 1 ? C.red : o.util > 0.8 ? C.yellow : C.green}
            />
          );
        })}
      </Scene>

      <div className="grid grid-cols-2 gap-2 @2xl:grid-cols-5">
        <Stat label="Latencia p95" value={`${r.p95} ms`} tone={r.p95 > 1000 ? "bad" : r.p95 > 400 ? "warn" : "good"} />
        <Stat label="Errores" value={pct(r.errorRate)} tone={r.errorRate > 0.05 ? "bad" : r.errorRate > 0.005 ? "warn" : "good"} />
        <Stat label="Degradadas" value={pct(r.degradedRate)} tone={r.degradedRate > 0 ? "warn" : "text"} hint="Respondidas con un plan B (sin el servicio opcional)" />
        <Stat label="Réplicas" value={r.replicas} />
        <Stat label="Costo" value={`$${r.cost}/mes`} tone={r.cost > 500 ? "warn" : "text"} />
      </div>

      <div className="grid gap-3 @4xl:grid-cols-[1.25fr_1fr]">
        <ServiceTable t={t} r={r} design={design} chaos={chaos} rep={rep} flip={flip} />
        <div className="space-y-3">
          <Scores r={r} />
          <div className="space-y-1.5 rounded-2xl border border-[var(--win-line)] p-3">
            <p className="text-[12px] font-semibold">Recomendaciones</p>
            {r.tips.map((tip, i) => (
              <p key={tip.text} className="flex animate-fade items-start gap-2 text-[12px] leading-snug text-ctp-subtext1" style={{ animationDelay: `${i * 40}ms` }}>
                <span className={`mt-1 size-2 shrink-0 rounded-full ${tip.tone === "bad" ? "bg-ctp-red" : tip.tone === "warn" ? "bg-ctp-yellow" : tip.tone === "good" ? "bg-ctp-green" : "bg-ctp-blue"}`} />
                {tip.text}
              </p>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-2 @2xl:grid-cols-2">
        {challenges.map((ch) => (
          <div key={ch.title} className={`flex items-start gap-3 rounded-2xl border p-3 transition-all duration-500 ${ch.ok ? "border-ctp-green/50 bg-ctp-green/8" : "border-[var(--win-line)]"}`}>
            <span className={`grid size-8 shrink-0 place-items-center rounded-full transition-all duration-500 ${ch.ok ? "scale-110 bg-ctp-green text-white" : "bg-fg/[0.06] text-ctp-overlay1"}`}>
              <Icon name={ch.ok ? "check" : "star"} className="size-4" />
            </span>
            <div>
              <p className="text-[12.5px] font-semibold">Reto: {ch.title}</p>
              <p className="text-[12px] text-ctp-overlay1">{ch.goal}</p>
            </div>
          </div>
        ))}
      </div>

      <Note tone="teal" title="Cómo leer el laboratorio">
        Cada réplica cuesta ${REPLICA_COST}/mes. La latencia de un servicio crece como <span className="font-mono">base ÷ (1 − uso)</span>, así que pasar de 70% a 95% de CPU la multiplica por seis. Los saltos asíncronos por el broker no suman tiempo de espera. Sin circuit breaker, quien llama a un servicio caído o lento pierde el 75% de su capacidad esperando: así nacen las cascadas.
      </Note>
    </div>
  );
}

const pct = (x: number) => (x === 0 ? "0%" : x < 0.001 ? "<0.1%" : `${(x * 100).toFixed(x < 0.1 ? 1 : 0)}%`);

function ServiceTable({ t, r, design, chaos, rep, flip }: { t: Template; r: Result; design: Design; chaos: Chaos; rep: (id: string, d: number) => void; flip: (k: "down" | "slow", id: string) => void }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--win-line)]">
      <div className="grid grid-cols-[1fr_90px_auto_auto] items-center gap-2 border-b border-[var(--win-line)] bg-fg/[0.03] px-3 py-1.5 text-[10.5px] font-semibold tracking-wide text-ctp-overlay1 uppercase">
        <span>Servicio</span>
        <span>CPU</span>
        <span className="text-center">Réplicas</span>
        <span className="text-center">Provocar</span>
      </div>
      {t.svcs.map((s) => {
        const o = r.svcs[s.id];
        const n = design.replicas[s.id] ?? 1;
        const down = chaos.down.includes(s.id);
        const slow = chaos.slow.includes(s.id);
        return (
          <div key={s.id} className="grid grid-cols-[1fr_90px_auto_auto] items-center gap-2 border-b border-[var(--win-line)] px-3 py-1.5 last:border-0">
            <span className="flex min-w-0 items-center gap-2">
              <span className="grid size-6 shrink-0 place-items-center rounded-md" style={{ background: tint(s.color, 15), color: s.color }}>
                <Icon name={s.icon} className="size-3.5" />
              </span>
              <span className="truncate text-[12.5px] font-medium">{s.label}</span>
              {s.critical && <span className="rounded bg-ctp-red/12 px-1 text-[9.5px] font-semibold text-ctp-red">crítico</span>}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-fg/[0.08]">
                <span className="block h-full rounded-full transition-all duration-500" style={{ width: `${Math.min(100, o.util * 100)}%`, background: down ? C.muted : o.util > 1 ? C.red : o.util > 0.8 ? C.yellow : C.green }} />
              </span>
              <span className="w-8 text-right text-[10.5px] text-ctp-overlay1 tabular-nums">{down ? "—" : `${Math.round(Math.min(o.util, 9.99) * 100)}%`}</span>
            </span>
            <span className="flex items-center gap-1">
              <button type="button" onClick={() => rep(s.id, -1)} disabled={n <= 1} aria-label={`Quitar réplica de ${s.label}`} className="grid size-6 place-items-center rounded-md bg-fg/[0.06] hover:bg-fg/[0.12] disabled:opacity-30">
                <Icon name="minus" className="size-3" />
              </button>
              <span className="w-4 text-center text-[12.5px] font-semibold tabular-nums">{n}</span>
              <button type="button" onClick={() => rep(s.id, 1)} disabled={n >= 6} aria-label={`Agregar réplica a ${s.label}`} className="grid size-6 place-items-center rounded-md bg-fg/[0.06] hover:bg-fg/[0.12] disabled:opacity-30">
                <Icon name="plus" className="size-3" />
              </button>
            </span>
            <span className="flex gap-1">
              <button type="button" onClick={() => flip("down", s.id)} aria-pressed={down} className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${down ? "bg-ctp-red text-white" : "bg-fg/[0.06] text-ctp-subtext1 hover:bg-fg/[0.12]"}`}>
                Caer
              </button>
              <button type="button" onClick={() => flip("slow", s.id)} aria-pressed={slow} className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${slow ? "bg-ctp-yellow text-white" : "bg-fg/[0.06] text-ctp-subtext1 hover:bg-fg/[0.12]"}`}>
                Lento
              </button>
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Scores({ r }: { r: Result }) {
  const rows = [
    { k: "perf", label: "Rendimiento" },
    { k: "resil", label: "Resiliencia" },
    { k: "scale", label: "Escalabilidad" },
    { k: "cost", label: "Costo" },
  ] as const;
  return (
    <div className="space-y-1.5 rounded-2xl border border-[var(--win-line)] p-3">
      <p className="text-[12px] font-semibold">Evaluación del diseño</p>
      {rows.map((x) => {
        const v = r.scores[x.k];
        return (
          <div key={x.k} className="flex items-center gap-2">
            <span className="w-24 text-[12px] text-ctp-subtext1">{x.label}</span>
            <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-fg/[0.08]">
              <span className="block h-full rounded-full transition-all duration-700" style={{ width: `${v}%`, background: v > 70 ? C.green : v > 40 ? C.yellow : C.red }} />
            </span>
            <span className="w-8 text-right text-[11.5px] font-semibold tabular-nums">{v}</span>
          </div>
        );
      })}
    </div>
  );
}

"use client";

import { useContext, useState } from "react";
import { C, Code, H, Idea, Lead, Log, Note, Packets, Scene, SpeedCtx, Stat, Svc, tint, Toggle, useFlow, useLog, useLoop, Wire, type Flow, type Node, type NodeMap } from "./kit";

/** Lección 7: observabilidad — trazas distribuidas, logs correlacionados y métricas. */

type Span = { id: string; label: string; color: string; start: number; dur: number; depth: number; err?: boolean; live?: boolean };

const SV = {
  gw: { label: "gateway", color: C.accent },
  pedidos: { label: "pedidos", color: "#10b981" },
  pagos: { label: "pagos", color: "#f59e0b" },
  inventario: { label: "inventario", color: "#8b5cf6" },
  notif: { label: "notificaciones", color: "#ec4899" },
};

const nodes: Node[] = [
  { id: "cliente", x: 70, y: 150, label: "Cliente", icon: "user", color: C.blue, w: 108 },
  { id: "gw", x: 225, y: 150, label: "Gateway", icon: "route", color: C.accent, w: 120 },
  { id: "pedidos", x: 400, y: 150, label: "Pedidos", icon: "cart", color: "#10b981", w: 122 },
  { id: "pagos", x: 600, y: 55, label: "Pagos", icon: "card", color: "#f59e0b", w: 122 },
  { id: "inventario", x: 600, y: 150, label: "Inventario", icon: "package", color: "#8b5cf6", w: 132 },
  { id: "notif", x: 600, y: 245, label: "Notificaciones", icon: "bell", color: "#ec4899", w: 150 },
];
const at: NodeMap = Object.fromEntries(nodes.map((n) => [n.id, { x: n.x, y: n.y }]));
const by = Object.fromEntries(nodes.map((n) => [n.id, n]));

const hex = () => Math.floor(Math.random() * 0xffff).toString(16).padStart(4, "0");

export function LessonObserve() {
  const [slow, setSlow] = useState(true);
  const [fail, setFail] = useState(false);
  const [spans, setSpans] = useState<Span[]>([]);
  const [trace, setTrace] = useState("");
  const [hist, setHist] = useState<{ ms: number; err: boolean }[]>([]);
  const [lines, log] = useLog(40);
  const [flow, pkts] = useFlow();
  const speed = useContext(SpeedCtx);

  const go = async (f: Flow) => {
    const tid = hex() + hex();
    setTrace(tid);
    const list: Span[] = [];
    const put = (s: Span) => {
      const i = list.findIndex((x) => x.id === s.id);
      if (i >= 0) list[i] = s;
      else list.push(s);
      setSpans([...list]);
    };
    const L = (svc: keyof typeof SV, msg: string, tone?: "bad" | "warn") => log(`${svc.padEnd(10)} trace=${tid} ${tone === "bad" ? "ERROR" : tone === "warn" ? "WARN " : "INFO "} ${msg}`, tone ?? "dim");
    const pagosMs = 180;
    const invMs = slow ? 900 : 90;
    const par = Math.max(pagosMs, invMs);
    const notifStart = 70 + par + 10;
    const total = notifStart + 60 + 25;

    await f.send("cliente", "gw", { ms: 450, label: tid.slice(0, 4) });
    put({ id: "gw", label: "POST /pedidos", color: SV.gw.color, start: 0, dur: total, depth: 0, live: true });
    L("gw", "POST /api/pedidos");
    await f.send("gw", "pedidos", { ms: 450, label: tid.slice(0, 4) });
    put({ id: "pedidos", label: "crearPedido", color: SV.pedidos.color, start: 15, dur: total - 30, depth: 1, live: true });
    L("pedidos", "creando pedido #1043");
    // pagos e inventario en paralelo
    const leg = async (id: "pagos" | "inventario", ms: number) => {
      await f.send("pedidos", id, { ms: 420, label: tid.slice(0, 4) });
      const err = id === "pagos" && fail;
      put({ id, label: id === "pagos" ? "cobrar" : "reservarStock", color: SV[id].color, start: 70, dur: ms, depth: 2, live: true, err });
      L(id, id === "pagos" ? "cobrando $120" : "reservando 2 unidades");
      await f.sleep(ms * 1.4);
      if (err) L(id, "pasarela respondió 502 Bad Gateway", "bad");
      else if (ms > 500) L(id, `consulta lenta: ${ms} ms (SELECT … FOR UPDATE)`, "warn");
      await f.send(id, "pedidos", { ms: 420, color: err ? C.red : C.green });
      return !err;
    };
    const [okPay] = await Promise.all([leg("pagos", pagosMs), leg("inventario", invMs)]);
    if (okPay) {
      await f.send("pedidos", "notif", { ms: 420, label: tid.slice(0, 4) });
      put({ id: "notif", label: "enviarEmail", color: SV.notif.color, start: notifStart, dur: 60, depth: 2, live: true });
      L("notif", "email de confirmación enviado");
      await f.sleep(150);
      await f.send("notif", "pedidos", { ms: 380, color: C.green });
    }
    await f.send("pedidos", "gw", { ms: 420, color: okPay ? C.green : C.red });
    await f.send("gw", "cliente", { ms: 420, color: okPay ? C.green : C.red, label: okPay ? "201" : "502" });
    L("gw", `respuesta ${okPay ? 201 : 502} en ${okPay ? total : 70 + par + 25} ms`, okPay ? undefined : "bad");
    setHist((h) => [...h.slice(-23), { ms: okPay ? total : 70 + par + 25, err: !okPay }]);
    await f.sleep(2600);
  };

  useLoop(flow, `${slow}-${fail}`, go);

  const maxT = Math.max(400, ...spans.map((s) => s.start + s.dur));
  const last = hist[hist.length - 1];
  const errRate = hist.length ? Math.round((hist.filter((h) => h.err).length / hist.length) * 100) : 0;
  const p95 = hist.length ? [...hist].map((h) => h.ms).sort((a, b) => a - b)[Math.min(hist.length - 1, Math.floor(hist.length * 0.95))] : 0;
  const bottleneck = spans.filter((s) => s.depth === 2).sort((a, b) => b.dur - a.dur)[0];

  return (
    <div className="space-y-4">
      <Lead>
        En un monolito, un error deja un stack trace. Con microservicios, una petición cruza cinco servicios en cinco máquinas: ¿dónde se fue el tiempo? ¿quién falló? La <b className="text-ctp-text">observabilidad</b> responde con tres herramientas unidas por un mismo <b className="text-ctp-text">trace id</b> que viaja en cada llamada.
      </Lead>

      <div className="flex flex-wrap gap-2">
        <Toggle on={slow} onChange={setSlow} tone="yellow">
          Inventario lento
        </Toggle>
        <Toggle on={fail} onChange={setFail} tone="red">
          Pagos falla
        </Toggle>
      </div>

      <Scene w={760} h={300} label="Petición con trazado distribuido">
        <Wire a={at.cliente} b={at.gw} />
        <Wire a={at.gw} b={at.pedidos} />
        {(["pagos", "inventario", "notif"] as const).map((id) => (
          <Wire key={id} a={at.pedidos} b={at[id]} color={tint(SV[id].color, 45)} />
        ))}
        <Packets pkts={pkts} at={at} />
        {nodes.map((n) => (
          <Svc key={n.id} n={by[n.id]} state={n.id === "pagos" && fail ? "down" : n.id === "inventario" && slow ? "slow" : "ok"} />
        ))}
      </Scene>

      <div className="rounded-2xl border border-[var(--win-line)] p-3.5">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-[12.5px] font-semibold">
            Traza <span className="font-mono text-accent">{trace || "…"}</span> · vista de cascada
          </p>
          {bottleneck && bottleneck.dur > 300 && <p className="animate-fade text-[11.5px] font-semibold text-ctp-yellow">⚠ Cuello de botella: {bottleneck.label} ({bottleneck.dur} ms)</p>}
        </div>
        <div className="space-y-1">
          {spans.map((s) => (
            <div key={trace + s.id} className="flex items-center gap-2">
              <span className="w-36 shrink-0 truncate text-[11.5px]" style={{ paddingLeft: s.depth * 12 }}>
                <span className="font-semibold" style={{ color: s.color }}>
                  {SV[s.id as keyof typeof SV]?.label}
                </span>{" "}
                <span className="text-ctp-overlay1">{s.label}</span>
              </span>
              <div className="relative h-5 flex-1 rounded bg-fg/[0.04]">
                <div
                  className="absolute inset-y-0.5 flex origin-left items-center justify-end rounded px-1.5 text-[10px] font-semibold text-white"
                  style={{
                    left: `${(s.start / maxT) * 100}%`,
                    width: `${Math.max(2, (s.dur / maxT) * 100)}%`,
                    background: s.err ? C.red : s.color,
                    animation: `m-grow ${Math.min(2400, 400 + s.dur * 1.4) / speed}ms linear both`,
                    boxShadow: bottleneck?.id === s.id && s.dur > 300 ? `0 0 0 2px ${C.yellow}` : undefined,
                  }}
                >
                  {s.dur / maxT > 0.07 ? `${s.dur} ms` : ""}
                </div>
              </div>
            </div>
          ))}
          {!spans.length && <p className="text-[12px] text-ctp-overlay1">Esperando la primera petición…</p>}
        </div>
      </div>

      <div className="grid gap-3 @3xl:grid-cols-[1fr_280px]">
        <Log lines={lines} title="Logs de todos los servicios (filtrados por trace id)" height="h-36" />
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Última" value={last ? `${last.ms} ms` : "—"} tone={last?.err ? "bad" : last && last.ms > 600 ? "warn" : "good"} />
            <Stat label="p95" value={p95 ? `${p95} ms` : "—"} tone={p95 > 600 ? "warn" : "text"} hint="El 95% de las peticiones tarda menos que esto" />
            <Stat label="Errores" value={`${errRate}%`} tone={errRate ? "bad" : "good"} />
            <Stat label="Peticiones" value={hist.length} />
          </div>
          <div className="rounded-xl bg-fg/[0.04] p-2">
            <p className="text-[10.5px] font-medium tracking-wide text-ctp-overlay1 uppercase">Latencia por petición</p>
            <svg viewBox="0 0 240 50" className="mt-1 w-full">
              {hist.map((h, i) => {
                const hh = Math.max(3, (h.ms / 1400) * 46);
                return <rect key={i} x={i * 10} y={50 - hh} width={7} height={hh} rx={2} fill={h.err ? C.red : h.ms > 600 ? C.yellow : C.green} className="lrn-in" />;
              })}
            </svg>
          </div>
        </div>
      </div>

      <Note tone="teal" title="Léelo como lo haría un ingeniero de guardia">
        {fail
          ? "La métrica de errores se dispara, la traza marca en rojo el span de pagos y el log con el mismo trace id dice exactamente por qué: la pasarela respondió 502. Tres herramientas, una sola historia."
          : slow
            ? "La traza muestra que pagos e inventario corren en paralelo, pero inventario tarda 900 ms y define el tiempo total. Optimizar pagos no serviría de nada: la traza te dice dónde está el tiempo."
            : "Todo en verde: la petición completa tarda alrededor de 300 ms. Activa un problema y mira cómo lo delatan la traza, los logs y las métricas."}
      </Note>

      <H>Los tres pilares</H>
      <div className="grid gap-3 @3xl:grid-cols-3">
        <Idea icon="route" title="Trazas" color={C.accent}>
          El viaje completo de una petición, con un span por servicio. OpenTelemetry + Jaeger, Tempo o Zipkin.
        </Idea>
        <Idea icon="file" title="Logs" color="#10b981">
          Estructurados (JSON) y centralizados, siempre con trace id. Loki, Elasticsearch, CloudWatch.
        </Idea>
        <Idea icon="chart" title="Métricas" color="#f59e0b">
          Números en el tiempo: tasa, errores y duración (método RED). Prometheus + Grafana, con alertas sobre tus SLO.
        </Idea>
      </div>
      <Code
        lang="Log estructurado"
        code={`{"ts":"2026-12-05T21:40:03.120Z","level":"warn","service":"inventario",
 "trace_id":"4bf92f35","span_id":"a3ce929d","msg":"consulta lenta","duration_ms":900}`}
      />
      <Note title="Health checks">
        Cada servicio expone <span className="font-mono">/health/live</span> («estoy vivo, no me reinicies») y <span className="font-mono">/health/ready</span> («puedo recibir tráfico»). El orquestador los usa para reiniciar instancias colgadas y para no enviar tráfico a las que aún arrancan.
      </Note>
    </div>
  );
}

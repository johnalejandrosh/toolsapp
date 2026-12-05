"use client";

import { useState } from "react";
import { Btn, C, Chips, Code, H, Idea, Lead, Log, Note, Packets, Scene, Stat, Svc, tint, Toggle, useFlow, useLog, useLoop, Wire, type Flow, type Node, type NodeMap } from "./kit";

/** Lección 3: comunicación síncrona (petición/respuesta) vs asíncrona (eventos). */

type Mode = "sync" | "async";
type Seg = { id: string; label: string; color: string; start: number; dur: number; bg?: boolean; fail?: boolean };

const SVCS = [
  { id: "pagos", label: "Pagos", icon: "card", color: "#f59e0b", ms: 320 },
  { id: "inventario", label: "Inventario", icon: "package", color: "#8b5cf6", ms: 140 },
  { id: "envios", label: "Envíos", icon: "truck", color: "#ef4444", ms: 200 },
  { id: "notif", label: "Notificaciones", icon: "bell", color: "#ec4899", ms: 160 },
  { id: "analitica", label: "Analítica", icon: "chart", color: "#14b8a6", ms: 90 },
] as const;
const NET = 40; // ms simulados por salto de red
const TIMEOUT = 1000;
const SCALE = 1500; // ms que caben en la línea de tiempo

const ys = [50, 122, 194, 266, 338];

export function LessonComms() {
  const [mode, setMode] = useState<Mode>("sync");
  const [down, setDown] = useState(false);
  const [extra, setExtra] = useState(false);
  const [queued, setQueued] = useState(0);
  const [stats, setStats] = useState({ ok: 0, fail: 0, wait: 0 });
  const [tl, setTl] = useState<Seg[]>([]);
  const [lines, log, clearLog] = useLog();
  const [flow, pkts] = useFlow();
  const sync = mode === "sync";

  const svcs = SVCS.filter((s) => s.id !== "analitica" || extra);
  const nodes: Node[] = [
    { id: "cliente", x: 80, y: 194, label: "Cliente", sub: "app móvil", icon: "user", color: C.blue, w: 120 },
    { id: "pedidos", x: 255, y: 194, label: "Pedidos", sub: "POST /pedidos", icon: "cart", color: "#10b981", w: 134 },
    { id: "broker", x: 460, y: 194, label: "Broker", sub: "Kafka / RabbitMQ", icon: "inbox", color: C.accent, w: 140 },
    ...svcs.map((s, i) => ({ id: s.id, x: 650, y: ys[i], label: s.label, icon: s.icon, color: s.color, w: 152 }) as Node),
  ];
  const at: NodeMap = Object.fromEntries(nodes.map((n) => [n.id, { x: n.x, y: n.y }]));
  const by = Object.fromEntries(nodes.map((n) => [n.id, n]));

  const order = async (f: Flow) => {
    const segs: Seg[] = [];
    const add = (s: Seg) => {
      segs.push(s);
      setTl([...segs]);
    };
    setTl([]);
    await f.send("cliente", "pedidos", { ms: 500, label: "Comprar" });
    if (sync) {
      let t = NET;
      for (const s of svcs) {
        const isDown = down && s.id === "notif";
        await f.send("pedidos", s.id, { ms: 520, until: isDown ? 0.8 : 1, color: s.color, label: "POST" });
        if (isDown) {
          f.ping(s.id, C.red);
          log(`pedidos → ${s.id}: sin respuesta… esperando`, "warn");
          await f.sleep(900);
          add({ id: s.id, label: `${s.label} · timeout`, color: C.red, start: t, dur: TIMEOUT, fail: true });
          await f.send(s.id, "pedidos", { ms: 450, color: C.red, from: 0.2, label: "timeout" });
          await f.send("pedidos", "cliente", { ms: 500, color: C.red, label: "500" });
          log(`✗ El pedido falló porque ${s.label} no respondió (${t + TIMEOUT} ms)`, "bad");
          setStats((x) => ({ ...x, fail: x.fail + 1, wait: t + TIMEOUT }));
          await f.sleep(900);
          return;
        }
        await f.sleep(s.ms / 2);
        add({ id: s.id, label: s.label, color: s.color, start: t, dur: s.ms + NET * 2 });
        t += s.ms + NET * 2;
        await f.send(s.id, "pedidos", { ms: 460, color: C.green, r: 4 });
      }
      await f.send("pedidos", "cliente", { ms: 500, color: C.green, label: "201" });
      log(`✓ Pedido confirmado: el cliente esperó ${t + NET} ms (${svcs.length} llamadas en cadena)`, "good");
      setStats((x) => ({ ...x, ok: x.ok + 1, wait: t + NET }));
      await f.sleep(700);
      return;
    }
    // Asíncrono: publicar el evento y responder de inmediato
    await f.send("pedidos", "broker", { ms: 500, label: "PedidoCreado", color: C.accent });
    add({ id: "pub", label: "Publicar evento", color: C.accent, start: NET, dur: 25 });
    f.fire("pedidos", "cliente", { ms: 500, color: C.green, label: "202" });
    setStats((x) => ({ ...x, ok: x.ok + 1, wait: NET * 2 + 25 }));
    log("✓ Pedido aceptado en 105 ms; el resto ocurre en segundo plano", "good");
    await Promise.all(
      svcs.map(async (s, i) => {
        const isDown = down && s.id === "notif";
        await f.sleep(i * 60);
        if (isDown) {
          await f.send("broker", s.id, { ms: 520, color: s.color, until: 0.55 });
          setQueued((q) => q + 1);
          add({ id: s.id, label: `${s.label} · en cola`, color: C.yellow, start: 105 + i * 20, dur: 300, bg: true, fail: true });
          return;
        }
        await f.send("broker", s.id, { ms: 520, color: s.color });
        f.ping(s.id, s.color);
        add({ id: s.id, label: s.label, color: s.color, start: 105 + i * 20, dur: s.ms + NET, bg: true });
      }),
    );
    await f.sleep(500);
  };

  useLoop(flow, `${mode}-${down}-${extra}`, async (f) => {
    // Si Notificaciones volvió, procesa lo que quedó en su cola
    if (!sync && !down && queued > 0) {
      log(`Notificaciones volvió: procesando ${queued} mensaje${queued > 1 ? "s" : ""} pendiente${queued > 1 ? "s" : ""}`, "accent");
      for (let i = 0; i < queued; i++) {
        f.fire("broker", "notif", { ms: 450, color: "#ec4899" });
        setQueued((q) => Math.max(0, q - 1));
        await f.sleep(160);
      }
      await f.sleep(400);
    }
    await order(f);
  });

  const reset = () => {
    setStats({ ok: 0, fail: 0, wait: 0 });
    setTl([]);
    clearLog();
  };

  const fg = tl.filter((s) => !s.bg);
  const bg = tl.filter((s) => s.bg);

  return (
    <div className="space-y-4">
      <Lead>
        Los servicios conversan de dos maneras. En la <b className="text-ctp-text">síncrona</b> uno llama y <b className="text-ctp-text">espera</b> la respuesta (REST, gRPC). En la <b className="text-ctp-text">asíncrona</b> uno publica un mensaje o evento y <b className="text-ctp-text">sigue con lo suyo</b>; quien esté interesado lo procesa cuando pueda. Mira qué pasa con un pedido en cada caso:
      </Lead>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Chips<Mode>
          value={mode}
          onChange={(m) => {
            setMode(m);
            reset();
          }}
          options={[
            { id: "sync", label: "Síncrona · REST" },
            { id: "async", label: "Asíncrona · eventos" },
          ]}
        />
        <div className="flex flex-wrap gap-2">
          <Toggle on={down} onChange={setDown} tone="red">
            Notificaciones caída
          </Toggle>
          <Btn icon="plus" active={extra} onClick={() => setExtra((v) => !v)}>
            {extra ? "Quitar Analítica" : "Agregar servicio de Analítica"}
          </Btn>
        </div>
      </div>

      <Scene w={760} h={390} label="Comunicación entre servicios">
        <Wire a={at.cliente} b={at.pedidos} />
        <g style={{ opacity: sync ? 1 : 0, transition: "opacity .5s" }}>
          {svcs.map((s) => (
            <Wire key={s.id} a={at.pedidos} b={at[s.id]} color={tint(s.color, 45)} />
          ))}
        </g>
        <g style={{ opacity: sync ? 0 : 1, transition: "opacity .5s" }}>
          <Wire a={at.pedidos} b={at.broker} color={tint(C.accent, 50)} label="publica" />
          {svcs.map((s) => (
            <Wire key={s.id} a={at.broker} b={at[s.id]} color={tint(s.color, 45)} dash />
          ))}
        </g>
        <Packets pkts={pkts} at={at} />
        <g style={{ opacity: sync ? 0 : 1, transition: "opacity .5s" }}>
          <Svc n={by.broker} badge="suscriptores" badgeColor={C.accent} />
        </g>
        <Svc n={by.cliente} />
        <Svc n={by.pedidos} />
        {svcs.map((s) => (
          <Svc key={s.id} n={by[s.id]} state={down && s.id === "notif" ? "down" : "ok"} badge={s.id === "notif" && queued > 0 && !sync ? `${queued} en cola` : s.id === "analitica" ? "nuevo" : undefined} badgeColor={s.id === "notif" ? C.yellow : C.teal} />
        ))}
      </Scene>

      <div className="space-y-2 rounded-2xl border border-[var(--win-line)] p-3.5">
        <div className="flex items-baseline justify-between">
          <p className="text-[12.5px] font-semibold">Línea de tiempo del último pedido</p>
          <p className="text-[11px] text-ctp-overlay1 tabular-nums">0 — {SCALE} ms</p>
        </div>
        <Track label="El cliente espera" segs={fg} />
        {!sync && <Track label="En segundo plano" segs={bg} stack />}
      </div>

      <div className="grid grid-cols-2 gap-2 @2xl:grid-cols-4">
        <Stat label="Espera del cliente" value={stats.wait ? `${stats.wait} ms` : "—"} tone={stats.wait > 600 ? "bad" : stats.wait ? "good" : "text"} />
        <Stat label="Pedidos OK" value={stats.ok} tone="good" />
        <Stat label="Pedidos fallidos" value={stats.fail} tone={stats.fail ? "bad" : "text"} />
        <Stat label="Mensajes en cola" value={sync ? "—" : queued} tone={queued ? "warn" : "text"} />
      </div>

      <Log lines={lines} title="Lo que está pasando" height="h-28" />

      <Note tone={sync ? (down ? "bad" : "warn") : "good"} title={sync ? "Síncrona: simple, pero acopla en el tiempo" : "Asíncrona: desacoplada y tolerante a fallos"}>
        {sync
          ? down
            ? "Una sola dependencia caída tumba todo el pedido, y el cliente además esperó el timeout completo. En una cadena síncrona la disponibilidad se multiplica: 5 servicios al 99% dan ~95%."
            : "El cliente espera la suma de todas las llamadas. Cada servicio nuevo hace el pedido más lento, y Pedidos tiene que conocer (y cambiar por) cada servicio que llama."
          : extra
            ? "Analítica se suscribió al evento PedidoCreado sin tocar una sola línea de Pedidos. Ese es el gran beneficio: el productor no sabe quién lo escucha."
            : down
              ? "Notificaciones está caída, pero el pedido se aceptó igual. Sus mensajes esperan en la cola y se procesan solos cuando vuelva (apaga el interruptor para verlo)."
              : "El cliente recibe respuesta en cuanto el evento se guarda en el broker. Pagos, Inventario, Envíos y Notificaciones trabajan en paralelo, cada uno a su ritmo."}
      </Note>

      <div className="grid gap-3 @3xl:grid-cols-2">
        <Code
          lang="Síncrono · REST"
          code={`// Pedidos llama y espera a cada servicio
const pago = await fetch("http://pagos/cobros", {
  method: "POST",
  body: JSON.stringify({ pedidoId, total }),
  signal: AbortSignal.timeout(1000), // ¡siempre un timeout!
});
if (!pago.ok) throw new Error("No se pudo cobrar");`}
        />
        <Code
          lang="Asíncrono · evento"
          code={`// Pedidos publica un hecho y sigue con su vida
await broker.publish("pedidos", {
  tipo: "PedidoCreado",
  id: "evt_8f2c",          // para deduplicar
  pedidoId, clienteId, total,
  ocurrioEn: new Date().toISOString(),
});
return res.status(202).json({ pedidoId });`}
        />
      </div>

      <H>¿Cuál uso?</H>
      <div className="grid gap-3 @3xl:grid-cols-2">
        <Idea icon="globe" title="REST / HTTP" color={C.blue}>
          Ideal para consultas y para cuando necesitas la respuesta ya («¿cuánto stock hay?»). Universal y fácil de depurar.
        </Idea>
        <Idea icon="bolt" title="gRPC" color={C.blue}>
          Llamadas binarias muy rápidas con contratos tipados (Protocol Buffers). Muy usado entre servicios internos.
        </Idea>
        <Idea icon="inbox" title="Colas de mensajes" color={C.accent}>
          Un mensaje lo procesa un solo consumidor (RabbitMQ, SQS). Perfecto para repartir trabajo: emails, imágenes, cobros.
        </Idea>
        <Idea icon="nodes" title="Streams de eventos" color={C.accent}>
          Muchos suscriptores leen el mismo evento y puede reprocesarse luego (Kafka, Pulsar). Base de arquitecturas orientadas a eventos.
        </Idea>
      </div>
      <Note tone="warn" title="Ojo con los mensajes duplicados">
        Los brokers suelen garantizar entrega <b>al menos una vez</b>: un mismo evento puede llegar dos veces. Haz consumidores <b>idempotentes</b>: guarda el id del evento procesado y, si se repite, ignóralo.
      </Note>
    </div>
  );
}

function Track({ label, segs, stack }: { label: string; segs: Seg[]; stack?: boolean }) {
  return (
    <div className="flex items-start gap-3">
      <p className="w-28 shrink-0 pt-1 text-[11.5px] text-ctp-overlay1">{label}</p>
      <div className={`relative flex-1 rounded-lg bg-fg/[0.04] ${stack ? "min-h-6" : "h-7"}`} style={stack ? { height: Math.max(1, segs.length) * 18 + 8 } : undefined}>
        {segs.map((s, i) => (
          <div
            key={s.id + i}
            className="absolute flex animate-fade items-center overflow-hidden rounded-md px-1.5 text-[10px] font-semibold whitespace-nowrap text-white transition-all"
            style={{
              left: `${(s.start / SCALE) * 100}%`,
              width: `${Math.max(1.5, (s.dur / SCALE) * 100)}%`,
              top: stack ? 4 + i * 18 : 4,
              height: stack ? 15 : 20,
              background: s.fail ? `repeating-linear-gradient(45deg, ${s.color}, ${s.color} 5px, color-mix(in srgb, ${s.color} 70%, #000) 5px, color-mix(in srgb, ${s.color} 70%, #000) 10px)` : s.color,
            }}
            title={`${s.label}: ${s.dur} ms`}
          >
            {s.label}
          </div>
        ))}
      </div>
    </div>
  );
}

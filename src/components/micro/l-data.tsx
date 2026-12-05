"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icons";
import { Btn, C, Chips, Code, H, Idea, Lead, Note, Packets, Scene, Svc, tint, useFlow, useLoop, once, Wire, type Flow, type Node, type NodeMap } from "./kit";

/** Lección 5: datos por servicio y transacciones distribuidas con sagas. */

export function LessonData() {
  return (
    <div className="space-y-4">
      <Lead>
        Regla de oro: <b className="text-ctp-text">cada servicio es dueño de sus datos</b> y nadie más entra a su base de datos. Suena simple, pero cambia todo: ya no hay JOIN entre servicios ni una transacción que abarque varios. Veamos por qué vale la pena y cómo se resuelve.
      </Lead>
      <SharedDb />
      <H>Sagas: transacciones que cruzan servicios</H>
      <Lead>
        Un pedido necesita reservar stock, cobrar y programar el envío, en tres servicios con tres bases de datos. Como no existe un <span className="font-mono text-[12.5px]">COMMIT</span> global, una <b className="text-ctp-text">saga</b> encadena transacciones locales; si un paso falla, ejecuta <b className="text-ctp-text">compensaciones</b> que deshacen los anteriores.
      </Lead>
      <Saga />
      <H>Herramientas para los datos repartidos</H>
      <div className="grid gap-3 @3xl:grid-cols-2">
        <Idea icon="calendar" title="Consistencia eventual">
          Por unos milisegundos los servicios pueden no estar de acuerdo (el pedido existe pero aún no está cobrado). La interfaz debe mostrarlo con estados claros: «procesando pago…».
        </Idea>
        <Idea icon="inbox" title="Patrón outbox">
          Guarda el cambio y el evento en la <b>misma</b> transacción local (tabla outbox). Un proceso aparte publica los eventos pendientes. Así nunca guardas sin avisar ni avisas sin guardar.
        </Idea>
        <Idea icon="layers" title="CQRS y vistas de lectura">
          Para consultas que cruzan servicios («pedidos con nombre del cliente»), un servicio escucha eventos y mantiene su propia vista ya combinada, optimizada para leer.
        </Idea>
        <Idea icon="link" title="Composición por API">
          Para casos sencillos, el gateway o un BFF consulta a varios servicios y une las respuestas. Fácil, pero suma latencia.
        </Idea>
      </div>
      <Code
        lang="Patrón outbox (SQL)"
        code={`BEGIN;
  UPDATE pedidos SET estado = 'CONFIRMADO' WHERE id = 42;
  INSERT INTO outbox (id, tipo, payload)
  VALUES ('evt_91a', 'PedidoConfirmado', '{"pedidoId":42}');
COMMIT;
-- un "relay" lee outbox y publica en el broker; si se cae, reintenta`}
      />
    </div>
  );
}

// ── Base compartida vs base por servicio ──────────────────────────────────

function SharedDb() {
  const [mode, setMode] = useState<"shared" | "own">("shared");
  const [broken, setBroken] = useState<string[]>([]);
  const [flow, pkts] = useFlow();
  const shared = mode === "shared";
  const SV = [
    { id: "clientes", label: "Clientes", icon: "user", color: "#0ea5e9" },
    { id: "pedidos", label: "Pedidos", icon: "cart", color: "#10b981" },
    { id: "facturas", label: "Facturación", icon: "file", color: "#f59e0b" },
    { id: "reportes", label: "Reportes", icon: "chart", color: "#8b5cf6" },
  ] as const;
  const nodes: Node[] = [
    ...SV.map((s, i) => ({ id: s.id, x: 110 + i * 180, y: 55, label: s.label, icon: s.icon, color: s.color, w: 140 }) as Node),
    { id: "db", x: 380, y: 200, label: "BD compartida", sub: "tabla clientes", icon: "database", color: "#64748b", w: 160 },
    ...SV.map((s, i) => ({ id: `db_${s.id}`, x: 110 + i * 180, y: 200, label: `bd_${s.id}`, icon: "database", color: s.color, w: 136, h: 42 }) as Node),
  ];
  const at: NodeMap = Object.fromEntries(nodes.map((n) => [n.id, { x: n.x, y: n.y }]));
  const by = Object.fromEntries(nodes.map((n) => [n.id, n]));

  useLoop(flow, mode, async (f) => {
    const s = SV[Math.floor(Math.random() * SV.length)];
    if (shared) {
      f.fire(s.id, "db", { ms: 650, r: 3.5, color: s.color });
    } else if (s.id === "clientes") {
      f.fire("clientes", "db_clientes", { ms: 500, r: 3.5, color: s.color });
    } else {
      // los demás piden los datos de clientes por su API
      f.fire(s.id, "clientes", { ms: 650, r: 3.5, color: s.color, label: "API" });
    }
    await f.sleep(450);
  });

  const migrate = () =>
    once(async () => {
      flow.ping(shared ? "db" : "db_clientes", C.yellow);
      setBroken([]);
      await flow.sleep(500);
      const hit = shared ? SV.map((s) => s.id).filter((x) => x !== "clientes") : [];
      for (const id of hit) {
        flow.fire(shared ? "db" : "db_clientes", id, { ms: 600, color: C.red, label: "column not found" });
      }
      await flow.sleep(620);
      hit.forEach((id) => flow.ping(id, C.red));
      setBroken(hit);
      await flow.sleep(2600);
      setBroken([]);
    });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Chips
          value={mode}
          onChange={(m) => {
            setMode(m);
            setBroken([]);
          }}
          options={[
            { id: "shared", label: "Base de datos compartida" },
            { id: "own", label: "Una base por servicio" },
          ]}
        />
        <Btn icon="pencil" onClick={() => void migrate()}>
          Renombrar clientes.nombre → nombre_completo
        </Btn>
      </div>
      <Scene w={760} h={250} label="Base de datos compartida o por servicio">
        {shared
          ? SV.map((s) => <Wire key={s.id} a={at[s.id]} b={at.db} color={tint(s.color, 45)} />)
          : SV.map((s) => (
              <g key={s.id}>
                <Wire a={at[s.id]} b={at[`db_${s.id}`]} color={tint(s.color, 45)} />
                {s.id !== "clientes" && <Wire a={at[s.id]} b={at.clientes} bend={-28} color={tint(C.text, 14)} dash />}
              </g>
            ))}
        <Packets pkts={pkts} at={at} />
        {shared ? <Svc n={by.db} /> : SV.map((s) => <Svc key={s.id} n={by[`db_${s.id}`]} />)}
        {SV.map((s) => (
          <Svc key={s.id} n={by[s.id]} state={broken.includes(s.id) ? "down" : "ok"} />
        ))}
      </Scene>
      <Note tone={shared ? "bad" : "good"} title={shared ? "Base compartida: acoplamiento escondido" : "Una base por servicio: libertad para cambiar"}>
        {shared
          ? "Un cambio en la tabla de clientes rompe a Pedidos, Facturación y Reportes, que la leían directo. Nadie puede cambiar su esquema sin coordinar con todos: volviste a un monolito, pero distribuido."
          : "Solo Clientes conoce su esquema. Los demás usan su API (o sus eventos), que es un contrato estable: Clientes puede renombrar columnas o cambiar de base de datos sin romper a nadie."}
      </Note>
    </div>
  );
}

// ── Saga ───────────────────────────────────────────────────────────────────

type Style = "coreo" | "orq";
type Fail = "none" | "pago" | "envio";
type StepSt = "wait" | "run" | "ok" | "fail" | "undo";

const STEPS = [
  { id: "pedidos", label: "Crear pedido", undo: "Cancelar pedido", color: "#10b981", icon: "cart" },
  { id: "inventario", label: "Reservar stock", undo: "Liberar stock", color: "#8b5cf6", icon: "package" },
  { id: "pagos", label: "Cobrar $120", undo: "Reembolsar $120", color: "#f59e0b", icon: "card" },
  { id: "envios", label: "Programar envío", undo: "Cancelar envío", color: "#ef4444", icon: "truck" },
] as const;

const EVT_OK = ["PedidoCreado", "StockReservado", "PagoAprobado", "EnvioProgramado"];
const COMP_EVT = ["PedidoCancelado", "StockLiberado", "PagoReembolsado", "EnvioCancelado"];

function Saga() {
  const [style, setStyle] = useState<Style>("coreo");
  const [fail, setFail] = useState<Fail>("pago");
  const [st, setSt] = useState<StepSt[]>(["wait", "wait", "wait", "wait"]);
  const [badge, setBadge] = useState<Record<string, string>>({});
  const [flow, pkts] = useFlow();
  const coreo = style === "coreo";

  const nodes: Node[] = [
    ...STEPS.map((s, i) => ({ id: s.id, x: 110 + i * 180, y: 70, label: s.id === "pedidos" ? "Pedidos" : s.id === "inventario" ? "Inventario" : s.id === "pagos" ? "Pagos" : "Envíos", icon: s.icon, color: s.color, w: 136 }) as Node),
    { id: "orq", x: 380, y: 245, label: "Orquestador", sub: "saga de pedidos", icon: "route", color: C.accent, w: 150, h: 54 },
  ];
  const at: NodeMap = Object.fromEntries(nodes.map((n) => [n.id, { x: n.x, y: n.y }]));
  STEPS.forEach((s, i) => (at[`t_${s.id}`] = { x: 110 + i * 180, y: 245 }));
  const by = Object.fromEntries(nodes.map((n) => [n.id, n]));

  const setStep = (i: number, v: StepSt) => setSt((xs) => xs.map((x, j) => (j === i ? v : x)));
  const mark = (id: string, v: string) => setBadge((b) => ({ ...b, [id]: v }));
  const failAt = fail === "pago" ? 2 : fail === "envio" ? 3 : -1;

  // Un evento viaja por el bus: baja al bus, recorre, sube al destino
  const viaBus = async (f: Flow, from: string, to: string, label: string, color: string) => {
    await f.send(from, `t_${from}`, { ms: 420, label, color });
    await f.send(`t_${from}`, `t_${to}`, { ms: 260 + Math.abs(STEPS.findIndex((s) => s.id === to) - STEPS.findIndex((s) => s.id === from)) * 260, label, color });
    await f.send(`t_${to}`, to, { ms: 420, label, color });
  };

  const doStep = async (f: Flow, i: number) => {
    const s = STEPS[i];
    setStep(i, "run");
    f.ping(s.id, s.color);
    await f.sleep(380);
    if (i === failAt) {
      setStep(i, "fail");
      f.ping(s.id, C.red);
      mark(s.id, i === 2 ? "tarjeta rechazada" : "sin cobertura");
      return false;
    }
    setStep(i, "ok");
    mark(s.id, ["PENDIENTE", "2 reservados", "cobrado", "programado"][i]);
    return true;
  };

  const undoStep = async (f: Flow, i: number) => {
    const s = STEPS[i];
    f.ping(s.id, C.yellow);
    await f.sleep(300);
    setStep(i, "undo");
    mark(s.id, ["CANCELADO", "liberado", "reembolsado", "cancelado"][i]);
  };

  useLoop(flow, `${style}-${fail}`, async (f) => {
    setSt(["wait", "wait", "wait", "wait"]);
    setBadge({});
    await f.sleep(700);
    let failed = -1;
    for (let i = 0; i < STEPS.length; i++) {
      const s = STEPS[i];
      if (!coreo) await f.send("orq", s.id, { ms: 600, label: s.label, color: C.accent });
      else if (i > 0) await viaBus(f, STEPS[i - 1].id, s.id, EVT_OK[i - 1], STEPS[i - 1].color);
      const ok = await doStep(f, i);
      if (!coreo) await f.send(s.id, "orq", { ms: 560, color: ok ? C.green : C.red, label: ok ? "ok" : "falló" });
      if (!ok) {
        failed = i;
        break;
      }
    }
    if (failed === -1) {
      if (coreo) await viaBus(f, "envios", "pedidos", EVT_OK[3], STEPS[3].color);
      else await f.send("orq", "pedidos", { ms: 600, label: "Confirmar", color: C.accent });
      f.ping("pedidos", C.green);
      mark("pedidos", "CONFIRMADO");
    } else {
      // compensaciones en orden inverso
      for (let i = failed - 1; i >= 0; i--) {
        const s = STEPS[i];
        if (coreo) await viaBus(f, STEPS[i + 1].id, s.id, i + 1 === failed ? (failed === 2 ? "PagoRechazado" : "EnvioFallido") : COMP_EVT[i + 1], C.red);
        else await f.send("orq", s.id, { ms: 600, label: s.undo, color: C.yellow });
        await undoStep(f, i);
        if (!coreo) await f.send(s.id, "orq", { ms: 520, color: C.green, label: "ok" });
      }
    }
    await f.sleep(2800);
  });

  const icon = { wait: "minus", run: "pulse", ok: "check", fail: "x", undo: "undo" } as const;
  const tone = { wait: "text-ctp-overlay0 bg-fg/[0.05]", run: "text-accent bg-accent/12", ok: "text-ctp-green bg-ctp-green/12", fail: "text-ctp-red bg-ctp-red/12", undo: "text-ctp-yellow bg-ctp-yellow/15" };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Chips<Style>
          value={style}
          onChange={setStyle}
          options={[
            { id: "coreo", label: "Coreografía (eventos)" },
            { id: "orq", label: "Orquestación (director)" },
          ]}
        />
        <Chips<Fail>
          value={fail}
          onChange={setFail}
          options={[
            { id: "none", label: "Todo sale bien" },
            { id: "pago", label: "Falla el pago" },
            { id: "envio", label: "Falla el envío" },
          ]}
        />
      </div>
      <Scene w={760} h={300} label="Saga de un pedido">
        {coreo ? (
          <g className="lrn-in">
            <rect x={50} y={229} width={660} height={32} rx={16} fill={tint(C.accent, 8)} stroke={tint(C.accent, 35)} />
            <text x={380} y={290} textAnchor="middle" fontSize={10.5} fontWeight={650} fill={C.accent}>
              bus de eventos (Kafka)
            </text>
            {STEPS.map((s) => (
              <Wire key={s.id} a={at[s.id]} b={at[`t_${s.id}`]} color={tint(s.color, 40)} dash />
            ))}
          </g>
        ) : (
          <g className="lrn-in">
            {STEPS.map((s) => (
              <Wire key={s.id} a={at.orq} b={at[s.id]} color={tint(s.color, 40)} />
            ))}
          </g>
        )}
        <Packets pkts={pkts} at={at} />
        {!coreo && <Svc n={by.orq} hot />}
        {STEPS.map((s, i) => (
          <Svc key={s.id} n={by[s.id]} state={st[i] === "fail" ? "down" : "ok"} hot={st[i] === "run"} badge={badge[s.id]} badgeColor={st[i] === "undo" ? C.yellow : st[i] === "fail" ? C.red : badge[s.id] === "CONFIRMADO" ? C.green : s.color} />
        ))}
      </Scene>

      <div className="grid gap-2 @3xl:grid-cols-4">
        {STEPS.map((s, i) => (
          <div key={s.id} className="flex items-center gap-2.5 rounded-xl border border-[var(--win-line)] px-3 py-2">
            <span className={`grid size-7 shrink-0 place-items-center rounded-lg transition ${tone[st[i]]}`}>
              <Icon name={icon[st[i]]} className="size-3.5" />
            </span>
            <div className="min-w-0">
              <p className={`truncate text-[12px] font-semibold ${st[i] === "undo" ? "text-ctp-overlay1 line-through" : ""}`}>
                T{i + 1}. {s.label}
              </p>
              <p className={`truncate text-[11px] ${st[i] === "undo" ? "font-semibold text-ctp-yellow" : "text-ctp-overlay1"}`}>{st[i] === "undo" ? `↩ ${s.undo}` : `Compensa: ${s.undo}`}</p>
            </div>
          </div>
        ))}
      </div>

      <Note tone={coreo ? "teal" : "hl"} title={coreo ? "Coreografía: cada servicio reacciona a eventos" : "Orquestación: un director da las órdenes"}>
        {coreo
          ? "No hay un jefe: cada servicio escucha un evento, hace su parte y publica otro. Muy desacoplado y fácil de extender, pero el flujo completo no está escrito en ningún lado: con muchos pasos cuesta seguirlo."
          : "Un orquestador conoce el proceso completo: envía comandos, recibe respuestas y, si algo falla, ordena las compensaciones en orden inverso. Más fácil de entender y monitorear; el riesgo es que concentre demasiada lógica."}
      </Note>
    </div>
  );
}

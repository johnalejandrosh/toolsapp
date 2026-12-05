"use client";

import { useState } from "react";
import { Chips, C, H, Idea, Lead, Note, Packets, Scene, Stat, Svc, tint, useFlow, useLoop, once, pick, Wire, type Flow, type Node, type NodeMap, type SvcState } from "./kit";

/** Lección 1: monolito vs microservicios, con la misma tienda en ambas formas. */

type Mode = "mono" | "micro";
type Case = "normal" | "pico" | "falla" | "deploy";

const MODS = [
  { id: "usuarios", label: "Usuarios", icon: "user", color: "#0ea5e9" },
  { id: "catalogo", label: "Catálogo", icon: "package", color: "#8b5cf6" },
  { id: "carrito", label: "Carrito", icon: "cart", color: "#10b981" },
  { id: "pagos", label: "Pagos", icon: "card", color: "#f59e0b" },
  { id: "envios", label: "Envíos", icon: "truck", color: "#ef4444" },
] as const;

const MONO_POS = [
  { x: 350, y: 112 },
  { x: 510, y: 112 },
  { x: 350, y: 172 },
  { x: 510, y: 172 },
  { x: 430, y: 232 },
];
const BOX = { x: 260, y: 56, w: 340, h: 212 };

function layout(mode: Mode) {
  const micro = mode === "micro";
  const ns: Node[] = [
    { id: "cliente", x: 90, y: 180, label: "Clientes", sub: "web y móvil", icon: "globe", color: C.blue },
    { id: "gw", x: micro ? 255 : BOX.x + 20, y: 180, label: "API Gateway", icon: "route", color: C.accent, w: 132 },
    { id: "db", x: 430, y: 318, label: "Base de datos", sub: "una para todo", icon: "database", color: "#64748b", w: 150 },
  ];
  MODS.forEach((m, i) => {
    const y = 52 + i * 64;
    ns.push({ id: m.id, x: micro ? 470 : MONO_POS[i].x, y: micro ? y : MONO_POS[i].y, label: m.label, icon: m.icon, color: m.color, w: micro ? 136 : 140, h: micro ? 48 : 44 });
    ns.push({ id: `db_${m.id}`, x: micro ? 660 : 430, y: micro ? y : 318, label: `bd_${m.id}`, icon: "database", color: m.color, w: 140, h: 40 });
  });
  return ns;
}

export function LessonIntro() {
  const [mode, setMode] = useState<Mode>("mono");
  const [kase, setKase] = useState<Case>("normal");
  const [stats, setStats] = useState({ ok: 0, err: 0 });
  const [flow, pkts] = useFlow();
  const micro = mode === "micro";
  const nodes = layout(mode);
  const by = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const at: NodeMap = { ...Object.fromEntries(nodes.map((n) => [n.id, { x: n.x, y: n.y }])), boxin: { x: BOX.x, y: 180 }, boxc: { x: BOX.x + BOX.w / 2, y: BOX.y + BOX.h / 2 } };

  const stateOf = (id: string): SvcState => {
    if (kase === "falla") return micro ? (id === "envios" ? "down" : "ok") : "down";
    if (kase === "deploy") return micro ? (id === "catalogo" ? "deploy" : "ok") : "deploy";
    return "ok";
  };
  const countOf = (id: string) => (kase === "pico" && micro && id === "pagos" ? 3 : kase === "deploy" && micro && id === "catalogo" ? 2 : 1);
  const monoCopies = kase === "pico" && !micro ? 3 : 1;

  const request = async (f: Flow, target: string) => {
    const st = stateOf(target);
    const hop = micro ? 420 : 600;
    if (micro) await f.send("cliente", "gw", { ms: hop });
    if (st === "down" || (st === "deploy" && !micro)) {
      // el servicio no responde: la petición rebota con error
      const code = st === "down" ? "500" : "503";
      if (micro) {
        await f.send("gw", target, { ms: hop, until: 0.75 });
        f.ping(target, C.red);
        await f.send(target, "gw", { ms: hop, from: 0.25, color: C.red, label: code });
        await f.send("gw", "cliente", { ms: hop, color: C.red });
      } else {
        await f.send("cliente", "boxin", { ms: hop });
        f.ping("boxc", C.red);
        await f.send("boxin", "cliente", { ms: hop, color: C.red, label: code });
      }
      setStats((s) => ({ ...s, err: s.err + 1 }));
      return;
    }
    await f.send(micro ? "gw" : "cliente", target, { ms: hop });
    const db = micro ? `db_${target}` : "db";
    await f.send(target, db, { ms: 380, r: 4, color: tint(C.text, 50) });
    await f.send(db, target, { ms: 380, r: 4, color: tint(C.text, 50) });
    if (micro) await f.send(target, "gw", { ms: hop, color: C.green });
    await f.send(micro ? "gw" : target, "cliente", { ms: hop, color: C.green });
    setStats((s) => ({ ...s, ok: s.ok + 1 }));
  };

  useLoop(flow, `${mode}-${kase}`, async (f) => {
    const target = kase === "pico" && Math.random() < 0.7 ? "pagos" : pick(MODS.map((m) => m.id));
    void once(() => request(f, target));
    await f.sleep(kase === "pico" ? 170 : 420);
  });

  const reset = () => setStats({ ok: 0, err: 0 });
  const running = micro ? MODS.reduce((n, m) => n + countOf(m.id), 0) : MODS.length * monoCopies;

  const story: Record<Case, { title: string; mono: string; micro: string }> = {
    normal: {
      title: "Funcionamiento normal",
      mono: "Todo vive en un solo proceso y una sola base de datos. Las llamadas entre módulos son funciones: rápidas y simples. Para un equipo pequeño es lo más productivo.",
      micro: "Cada capacidad del negocio es un servicio independiente, con su propia base de datos, que se comunica por la red. Un API Gateway es la puerta de entrada única para los clientes.",
    },
    pico: {
      title: "Black Friday: el 70% del tráfico va a Pagos",
      mono: "Para aguantar el pico solo hay una opción: copiar la aplicación ENTERA tres veces. Pagas memoria y CPU para Catálogo, Envíos y Usuarios aunque no lo necesiten.",
      micro: "Escalas solo Pagos a 3 instancias. El resto sigue igual. Usas los recursos justo donde está la carga.",
    },
    falla: {
      title: "Un error de memoria en el módulo de Envíos",
      mono: "Un fallo en Envíos tumba el proceso completo: nadie puede iniciar sesión, ver productos ni pagar. Todo comparte la misma suerte.",
      micro: "Solo falla Envíos. Los clientes siguen comprando y pagando; los envíos se procesan cuando el servicio vuelva. El fallo queda aislado.",
    },
    deploy: {
      title: "Publicar un cambio pequeño en Catálogo",
      mono: "Cambiar una línea en Catálogo obliga a compilar, probar y desplegar toda la aplicación. Mientras se reinicia, nada responde, así que los equipos despliegan con miedo y poco.",
      micro: "Solo se despliega Catálogo, y los demás servicios no se enteran. Cada equipo publica a su ritmo, muchas veces al día.",
    },
  };

  return (
    <div className="space-y-4">
      <Lead>
        Un <b className="text-ctp-text">microservicio</b> es una aplicación pequeña e independiente que hace <b className="text-ctp-text">una cosa del negocio</b> (pagos, catálogo, envíos…), tiene <b className="text-ctp-text">sus propios datos</b> y se despliega por su cuenta. Muchos de ellos, conversando por la red, forman el sistema. Compara la misma tienda en las dos arquitecturas:
      </Lead>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Chips<Mode>
          value={mode}
          onChange={(m) => {
            setMode(m);
            reset();
          }}
          options={[
            { id: "mono", label: "Monolito" },
            { id: "micro", label: "Microservicios" },
          ]}
        />
        <Chips<Case>
          value={kase}
          onChange={(k) => {
            setKase(k);
            reset();
          }}
          options={[
            { id: "normal", label: "Normal" },
            { id: "pico", label: "Pico de tráfico" },
            { id: "falla", label: "Falla un módulo" },
            { id: "deploy", label: "Desplegar" },
          ]}
        />
      </div>

      <Scene w={760} h={360} label="Monolito comparado con microservicios">
        {/* Caja del monolito (y sus copias al escalar) */}
        <g style={{ opacity: micro ? 0 : 1, transition: "opacity .5s" }}>
          {Array.from({ length: monoCopies - 1 }, (_, i) => monoCopies - 1 - i).map((k) => (
            <rect key={k} x={BOX.x + k * 9} y={BOX.y - k * 9} width={BOX.w} height={BOX.h} rx={18} fill={C.card} stroke={tint(C.accent, 45)} strokeWidth={1.5} className="lrn-in" />
          ))}
          <rect x={BOX.x} y={BOX.y} width={BOX.w} height={BOX.h} rx={18} fill={tint(C.accent, 5)} stroke={kase === "falla" ? C.red : tint(C.accent, 45)} strokeWidth={1.5} strokeDasharray="6 4" />
          <text x={BOX.x + 16} y={BOX.y + 24} fontSize={11.5} fontWeight={700} fill={C.accent}>
            Tienda · 1 proceso, 1 despliegue
          </text>
          {monoCopies > 1 && (
            <text x={BOX.x + BOX.w - 14} y={BOX.y + BOX.h - 14} fontSize={11.5} fontWeight={700} fill={C.peach} textAnchor="end" className="lrn-in">
              ×{monoCopies} copias completas
            </text>
          )}
          <Wire a={{ x: 430, y: BOX.y + BOX.h }} b={at.db} color={tint(C.text, 25)} />
        </g>

        {/* Conexiones de microservicios */}
        <g style={{ opacity: micro ? 1 : 0, transition: "opacity .5s .2s" }}>
          <Wire a={at.cliente} b={{ x: 255, y: 180 }} />
          {MODS.map((m) => (
            <g key={m.id}>
              <Wire a={{ x: 255, y: 180 }} b={{ x: 470, y: at[m.id].y }} />
              <Wire a={{ x: 470, y: at[m.id].y }} b={{ x: 660, y: at[m.id].y }} dash color={tint(m.color, 55)} />
            </g>
          ))}
        </g>
        {!micro && <Wire a={at.cliente} b={{ x: BOX.x, y: 180 }} />}

        <Packets pkts={pkts} at={at} />

        <g style={{ opacity: micro ? 0 : 1, transition: "opacity .4s" }}>
          <Svc n={by.db} />
        </g>
        {MODS.map((m) => (
          <g key={m.id} style={{ opacity: micro ? 1 : 0, transition: "opacity .5s" }}>
            <Svc n={by[`db_${m.id}`]} state={stateOf(m.id) === "down" ? "down" : "ok"} />
          </g>
        ))}
        <g style={{ opacity: micro ? 1 : 0, transition: "opacity .5s" }}>
          <Svc n={by.gw} />
        </g>
        <Svc n={by.cliente} />
        {MODS.map((m) => (
          <Svc key={m.id} n={by[m.id]} state={stateOf(m.id)} count={countOf(m.id)} hot={kase === "pico" && m.id === "pagos"} />
        ))}
      </Scene>

      <div className="grid grid-cols-2 gap-2 @2xl:grid-cols-4">
        <Stat label="Respondidas" value={stats.ok} tone="good" />
        <Stat label="Con error" value={stats.err} tone={stats.err ? "bad" : "text"} />
        <Stat label="Módulos corriendo" value={running} tone={running > 7 ? "warn" : "text"} hint="Copias de cada módulo en memoria" />
        <Stat label="Disponibilidad" value={stats.ok + stats.err ? `${Math.round((stats.ok / (stats.ok + stats.err)) * 100)}%` : "—"} tone={stats.err ? (stats.ok / (stats.ok + stats.err) < 0.5 ? "bad" : "warn") : "good"} />
      </div>

      <Note tone={micro ? "teal" : kase === "normal" ? "hl" : "bad"} title={`${story[kase].title} · ${micro ? "microservicios" : "monolito"}`}>
        {micro ? story[kase].micro : story[kase].mono}
      </Note>

      <H>Lo que ganas y lo que pagas</H>
      <div className="grid gap-3 @3xl:grid-cols-2">
        <div className="space-y-2">
          <Idea icon="bolt" title="Escalas por partes" color="#10b981">
            Solo lo que tiene carga recibe más instancias.
          </Idea>
          <Idea icon="shield" title="Fallos aislados" color="#10b981">
            Un servicio caído no tumba a los demás, si se diseña bien.
          </Idea>
          <Idea icon="user" title="Equipos autónomos" color="#10b981">
            Cada equipo es dueño de un servicio: lo cambia, lo prueba y lo despliega sin coordinarse con todos.
          </Idea>
          <Idea icon="layers" title="Tecnología a medida" color="#10b981">
            Cada servicio puede usar el lenguaje o la base de datos que mejor le sirva.
          </Idea>
        </div>
        <div className="space-y-2">
          <Idea icon="globe" title="La red falla y es lenta" color="#ef4444">
            Una llamada de función tarda nanosegundos; una por la red tarda milisegundos y puede perderse.
          </Idea>
          <Idea icon="database" title="Datos repartidos" color="#ef4444">
            No hay JOIN ni transacción entre servicios: se necesitan sagas y consistencia eventual.
          </Idea>
          <Idea icon="pulse" title="Operar es más difícil" color="#ef4444">
            Muchos despliegues, logs y métricas. Sin observabilidad no sabrás qué pasa.
          </Idea>
          <Idea icon="gear" title="Más infraestructura" color="#ef4444">
            Contenedores, orquestador, gateway, broker de mensajes, CI/CD por servicio…
          </Idea>
        </div>
      </div>
      <Note tone="warn" title="Regla práctica">
        Empieza con un <b>monolito modular</b> bien organizado. Pasa a microservicios cuando el dolor sea real: equipos que se pisan, partes que necesitan escalar distinto o despliegues que bloquean a todos. Los microservicios resuelven problemas de <b>organización y escala</b>, no de código desordenado.
      </Note>
    </div>
  );
}

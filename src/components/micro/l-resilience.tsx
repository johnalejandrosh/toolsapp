"use client";

import { useRef, useState } from "react";
import { C, Chips, Code, H, Idea, Lead, Note, Packets, Scene, Stat, Svc, tint, Toggle, useFlow, useLoop, once, Wire, type Flow, type Node, type NodeMap } from "./kit";

/** Lección 6: resiliencia — circuit breaker, timeouts, reintentos y fallas en cascada. */

type Health = "ok" | "slow" | "down";
type Br = "closed" | "open" | "half";

const POOL = 10;
const WIN = 8;
const OPEN_MS = 3500;

const nodes: Node[] = [
  { id: "cliente", x: 80, y: 130, label: "Clientes", icon: "user", color: C.blue, w: 116 },
  { id: "a", x: 285, y: 130, label: "Checkout", sub: "llama a Pagos", icon: "cart", color: "#10b981", w: 136 },
  { id: "brk", x: 475, y: 130, label: "Breaker", icon: "shield", color: C.accent, w: 116 },
  { id: "b", x: 665, y: 130, label: "Pagos", sub: "dependencia", icon: "card", color: "#f59e0b", w: 130 },
];
const at: NodeMap = Object.fromEntries(nodes.map((n) => [n.id, { x: n.x, y: n.y }]));
const by = Object.fromEntries(nodes.map((n) => [n.id, n]));

export function LessonResilience() {
  const [health, setHealth] = useState<Health>("ok");
  const [breaker, setBreaker] = useState(true);
  const [view, setView] = useState({ busy: 0, br: "closed" as Br, win: [] as boolean[] });
  const [stats, setStats] = useState({ ok: 0, fail: 0, fallback: 0, slowMs: 0 });
  const sim = useRef({ busy: 0, br: "closed" as Br, win: [] as boolean[], openedAt: 0, trial: false });
  const [flow, pkts] = useFlow();

  const sync = () => setView({ busy: sim.current.busy, br: sim.current.br, win: [...sim.current.win] });
  const bump = (k: "ok" | "fail" | "fallback") => setStats((s) => ({ ...s, [k]: s[k] + 1 }));

  const record = (ok: boolean) => {
    const s = sim.current;
    if (s.br === "half") {
      s.trial = false;
      if (ok) {
        s.br = "closed";
        s.win = [];
      } else {
        s.br = "open";
        s.openedAt = performance.now();
      }
      return;
    }
    s.win = [...s.win, ok].slice(-WIN);
    const fails = s.win.filter((x) => !x).length;
    if (breaker && s.win.length >= 5 && fails / s.win.length >= 0.5) {
      s.br = "open";
      s.openedAt = performance.now();
    }
  };

  const request = async (f: Flow) => {
    const s = sim.current;
    const pay = Math.random() < 0.65;
    await f.send("cliente", "a", { ms: 480, label: pay ? "pagar" : "ver carrito", color: pay ? C.accent : C.blue });
    if (s.busy >= POOL) {
      // sin hilos libres: Checkout ya no atiende NADA
      f.ping("a", C.red);
      bump("fail");
      return f.send("a", "cliente", { ms: 480, color: C.red, label: "503" });
    }
    s.busy++;
    sync();
    try {
      if (!pay) {
        await f.sleep(150);
        bump("ok");
        f.fire("a", "cliente", { ms: 480, color: C.green });
        return;
      }
      if (breaker && s.br === "open" && (performance.now() - s.openedAt) * f.speed > OPEN_MS) {
        s.br = "half";
        sync();
      }
      if (breaker && (s.br === "open" || (s.br === "half" && s.trial))) {
        // falla rápido y responde con un plan B
        await f.send("a", "brk", { ms: 380 });
        f.ping("brk", C.yellow);
        await f.send("brk", "a", { ms: 340, color: C.yellow, label: "fallback" });
        bump("fallback");
        f.fire("a", "cliente", { ms: 480, color: C.yellow, label: "pago pendiente" });
        return;
      }
      if (breaker && s.br === "half") s.trial = true;
      if (breaker) await f.send("a", "brk", { ms: 340 });
      await f.send(breaker ? "brk" : "a", "b", { ms: breaker ? 340 : 600, until: health === "ok" ? 1 : 0.85 });
      if (health === "ok") {
        f.ping("b", "#f59e0b");
        await f.sleep(120);
        await f.send("b", breaker ? "brk" : "a", { ms: breaker ? 340 : 600, color: C.green });
        if (breaker) await f.send("brk", "a", { ms: 340, color: C.green });
        record(true);
        bump("ok");
        f.fire("a", "cliente", { ms: 480, color: C.green });
        return;
      }
      // Pagos lento o caído: sin breaker se espera mucho (hilo ocupado); con breaker, timeout corto
      const wait = breaker ? 800 : health === "slow" ? 3200 : 4000;
      await f.sleep(wait);
      const ok = !breaker && health === "slow";
      setStats((x) => ({ ...x, slowMs: wait }));
      await f.send("b", breaker ? "brk" : "a", { ms: 400, from: 0.15, color: ok ? C.green : C.red, label: ok ? "200 (tarde)" : "timeout" });
      if (breaker) await f.send("brk", "a", { ms: 340, color: C.red });
      record(ok);
      bump(ok ? "ok" : "fail");
      f.fire("a", "cliente", { ms: 480, color: ok ? C.green : C.red, label: ok ? undefined : "error" });
    } finally {
      s.busy = Math.max(0, s.busy - 1);
      sync();
    }
  };

  useLoop(flow, `${health}-${breaker}`, async (f) => {
    void once(() => request(f));
    await f.sleep(330);
  });

  const reset = () => {
    sim.current = { busy: 0, br: "closed", win: [], openedAt: 0, trial: false };
    setView({ busy: 0, br: "closed", win: [] });
    setStats({ ok: 0, fail: 0, fallback: 0, slowMs: 0 });
  };

  const saturated = view.busy >= POOL;
  const brColor = view.br === "closed" ? C.green : view.br === "open" ? C.red : C.yellow;
  const brLabel = { closed: "CERRADO", open: "ABIERTO", half: "SEMIABIERTO" }[view.br];

  return (
    <div className="space-y-4">
      <Lead>
        En un sistema distribuido <b className="text-ctp-text">algo siempre está fallando</b>. El peligro no es que Pagos se caiga, sino que arrastre a todos: si Checkout espera indefinidamente a Pagos, se le acaban los hilos y deja de atender incluso lo que no necesita pagar. Eso es una <b className="text-ctp-text">falla en cascada</b>.
      </Lead>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[12.5px] font-semibold">Pagos está:</span>
          <Chips<Health>
            value={health}
            onChange={(h) => {
              setHealth(h);
              reset();
            }}
            options={[
              { id: "ok", label: "Sano" },
              { id: "slow", label: "Lento (3 s)" },
              { id: "down", label: "Colgado" },
            ]}
          />
        </div>
        <Toggle
          on={breaker}
          onChange={(v) => {
            setBreaker(v);
            reset();
          }}
        >
          Circuit breaker + timeout de 800 ms
        </Toggle>
      </div>

      <Scene w={760} h={250} label="Circuit breaker entre Checkout y Pagos">
        <Wire a={at.cliente} b={at.a} />
        {breaker ? (
          <>
            <Wire a={at.a} b={at.brk} />
            <Wire a={at.brk} b={at.b} color={view.br === "open" ? tint(C.red, 50) : C.line} dash={view.br === "open"} />
          </>
        ) : (
          <Wire a={at.a} b={at.b} />
        )}
        <Packets pkts={pkts} at={at} />
        <Svc n={by.cliente} />
        <Svc n={by.a} state={saturated ? "down" : view.busy > 6 ? "slow" : "ok"} badge={saturated ? "sin hilos: no atiende" : undefined} badgeColor={C.red} />
        {breaker && <Svc n={by.brk} hot={view.br !== "closed"} badge={brLabel} badgeColor={brColor} />}
        <Svc n={by.b} state={health === "ok" ? "ok" : health === "slow" ? "slow" : "down"} />
        {/* Pool de hilos de Checkout */}
        <g transform="translate(215 190)">
          <text x={0} y={-6} fontSize={10.5} fill={C.muted} fontWeight={600}>
            Hilos de Checkout {view.busy}/{POOL}
          </text>
          {Array.from({ length: POOL }, (_, i) => (
            <rect key={i} x={i * 14} y={0} width={11} height={16} rx={3} fill={i < view.busy ? (saturated ? C.red : view.busy > 6 ? C.yellow : C.green) : tint(C.text, 10)} style={{ transition: "fill .2s" }} />
          ))}
        </g>
      </Scene>

      <div className="grid gap-3 @3xl:grid-cols-[1fr_300px]">
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2 @2xl:grid-cols-4">
            <Stat label="Exitosas" value={stats.ok} tone="good" />
            <Stat label="Errores" value={stats.fail} tone={stats.fail ? "bad" : "text"} />
            <Stat label="Con plan B" value={stats.fallback} tone={stats.fallback ? "warn" : "text"} hint="Respondidas con fallback mientras el circuito está abierto" />
            <Stat label="Espera por fallo" value={stats.slowMs ? `${stats.slowMs} ms` : "—"} tone={stats.slowMs > 1000 ? "bad" : stats.slowMs ? "warn" : "text"} />
          </div>
          <Note tone={!breaker && health !== "ok" ? "bad" : breaker && health !== "ok" ? "good" : "teal"} title={!breaker && health !== "ok" ? "Falla en cascada" : breaker && health !== "ok" ? "El breaker contiene el daño" : "Todo sano"}>
            {!breaker && health !== "ok"
              ? "Cada petición a Pagos deja un hilo de Checkout esperando varios segundos. Los hilos se agotan y Checkout empieza a rechazar todo, incluso «ver carrito», que no tenía nada que ver con Pagos."
              : breaker && health !== "ok"
                ? "Tras varios fallos el circuito se ABRE: las llamadas a Pagos fallan al instante con un plan B («tu pago quedó pendiente») y los hilos quedan libres. Cada 3,5 s deja pasar una petición de prueba (SEMIABIERTO); si funciona, vuelve a CERRADO."
                : "El breaker está CERRADO y deja pasar todo. Cambia el estado de Pagos a lento o colgado, y compara con el breaker encendido y apagado."}
          </Note>
        </div>
        <div className="space-y-2 rounded-2xl border border-[var(--win-line)] p-3">
          <p className="text-[12px] font-semibold">Máquina de estados del breaker</p>
          <svg viewBox="0 0 280 150" className="w-full">
            {[
              { id: "closed", x: 50, y: 40, label: "CERRADO", c: C.green },
              { id: "open", x: 230, y: 40, label: "ABIERTO", c: C.red },
              { id: "half", x: 140, y: 120, label: "SEMIABIERTO", c: C.yellow },
            ].map((s) => {
              const on = breaker && view.br === s.id;
              return (
                <g key={s.id}>
                  {on && <circle cx={s.x} cy={s.y} r={33} fill="none" stroke={s.c} strokeWidth={2} className="lrn-pulse" />}
                  <circle cx={s.x} cy={s.y} r={27} fill={on ? s.c : tint(s.c, 14)} stroke={s.c} style={{ transition: "fill .3s" }} />
                  <text x={s.x} y={s.y + 3.5} textAnchor="middle" fontSize={s.id === "half" ? 6.8 : 8.5} fontWeight={700} fill={on ? "#fff" : s.c}>
                    {s.label}
                  </text>
                </g>
              );
            })}
            <g fill="none" stroke={C.muted} strokeWidth={1.2} fontSize={8.5}>
              <path d="M78 34 Q140 14 202 34" markerEnd="url(#mk)" />
              <path d="M222 66 Q205 110 168 118" markerEnd="url(#mk)" />
              <path d="M112 118 Q72 108 56 68" markerEnd="url(#mk)" />
            </g>
            <g fontSize={8.5} fill={C.muted} textAnchor="middle">
              <text x={140} y={16}>≥50% fallos</text>
              <text x={228} y={104}>pasan 3,5 s</text>
              <text x={56} y={104}>prueba OK</text>
            </g>
            <defs>
              <marker id="mk" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M0 0L8 4L0 8z" fill={C.muted} />
              </marker>
            </defs>
          </svg>
          <p className="text-[11px] text-ctp-overlay1">Últimas {WIN} llamadas a Pagos</p>
          <div className="flex gap-1">
            {Array.from({ length: WIN }, (_, i) => {
              const v = view.win[i];
              return <span key={i} className={`h-4 flex-1 rounded transition-colors ${v === undefined ? "bg-fg/10" : v ? "bg-ctp-green" : "bg-ctp-red"}`} />;
            })}
          </div>
        </div>
      </div>

      <H>Reintentos con espera exponencial</H>
      <Lead>
        Reintentar ayuda con fallos pasajeros, pero si mil clientes reintentan al mismo tiempo, rematan al servicio que intenta recuperarse. Por eso se espera cada vez más (<b className="text-ctp-text">backoff exponencial</b>) y con un poco de azar (<b className="text-ctp-text">jitter</b>) para no sincronizarse.
      </Lead>
      <Backoff />

      <H>El kit de resiliencia</H>
      <div className="grid gap-3 @3xl:grid-cols-2">
        <Idea icon="calendar" title="Timeouts siempre">
          Ninguna llamada por red sin límite de tiempo. Un timeout corto es mejor que un hilo bloqueado para siempre.
        </Idea>
        <Idea icon="grid" title="Bulkheads (compartimentos)">
          Separa pools de hilos o conexiones por dependencia, como los compartimentos de un barco: si una se inunda, las demás siguen.
        </Idea>
        <Idea icon="sparkle" title="Fallbacks">
          Un plan B razonable: datos en caché, un valor por defecto, encolar para después o una versión reducida de la página.
        </Idea>
        <Idea icon="key" title="Idempotencia">
          Si reintentas un cobro, no debe cobrarse dos veces: envía una llave de idempotencia y que el servidor ignore repetidos.
        </Idea>
      </div>
      <Code
        lang="Circuit breaker (Node.js con opossum)"
        code={`const breaker = new CircuitBreaker(cobrar, {
  timeout: 800,                   // falla si tarda más de 800 ms
  errorThresholdPercentage: 50,   // abre con 50% de errores
  resetTimeout: 3500,             // luego prueba de nuevo
});
breaker.fallback(() => ({ estado: "pendiente" }));
await breaker.fire(pedido);`}
      />
    </div>
  );
}

/** Cuatro clientes reintentando: sin jitter chocan, con jitter se reparten. */
function Backoff() {
  const [jitter, setJitter] = useState(true);
  const [run, setRun] = useState(0);
  const delays = [0, 100, 200, 400, 800];
  const rows = [0, 1, 2, 3].map((r) => {
    let t = 0;
    return delays.map((d, i) => {
      t += d * (jitter ? 0.6 + ((r * 37 + i * 53) % 80) / 100 : 1);
      return t;
    });
  });
  const max = 1700;
  return (
    <div className="space-y-2 rounded-2xl border border-[var(--win-line)] p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <Toggle
          on={jitter}
          onChange={(v) => {
            setJitter(v);
            setRun((n) => n + 1);
          }}
        >
          Jitter (azar)
        </Toggle>
        <button type="button" onClick={() => setRun((n) => n + 1)} className="rounded-lg bg-fg/[0.06] px-2.5 py-1.5 text-[12px] font-medium hover:bg-fg/[0.1]">
          ▶ Repetir
        </button>
        <span className="text-[11.5px] text-ctp-overlay1">Esperas: 100 → 200 → 400 → 800 ms</span>
      </div>
      <div key={run} className="space-y-1.5">
        {rows.map((r, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="w-16 shrink-0 text-[11px] text-ctp-overlay1">Cliente {i + 1}</span>
            <div className="relative h-5 flex-1 rounded-md bg-fg/[0.04]">
              {r.map((t, j) => (
                <span key={j} className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 animate-pop rounded-full border-2 border-ctp-base" style={{ left: `${(t / max) * 100}%`, background: j === 0 ? C.accent : C.yellow, animationDelay: `${t * 1.2}ms` }} />
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className="text-[11.5px] text-ctp-overlay1">{jitter ? "Con jitter los reintentos se reparten en el tiempo y el servicio recibe una carga suave." : "Sin jitter todos reintentan en el mismo instante: picos que vuelven a tumbar el servicio («thundering herd»)."}</p>
    </div>
  );
}

"use client";

import { useRef, useState } from "react";
import { Btn, C, H, Idea, Lead, Log, Note, Packets, Scene, Stat, Svc, tint, Toggle, useFlow, useLog, useLoop, once, Wire, type Flow, type Node, type NodeMap } from "./kit";

/** Lección 4: API Gateway, balanceo de carga y descubrimiento de servicios. */

type Inst = { id: string; n: number; up: boolean; reg: boolean; hits: number };

const CAT = "#8b5cf6";

export function LessonGateway() {
  const [auth, setAuth] = useState(true);
  const [limit, setLimit] = useState(true);
  const [cache, setCache] = useState(false);
  const [inst, setInst] = useState<Inst[]>([
    { id: "c1", n: 1, up: true, reg: true, hits: 0 },
    { id: "c2", n: 2, up: true, reg: true, hits: 0 },
    { id: "c3", n: 3, up: true, reg: true, hits: 0 },
  ]);
  const [stats, setStats] = useState({ ok: 0, e401: 0, e429: 0, hit: 0, retry: 0 });
  const rr = useRef({ n: 0, seq: 3, burst: 0 });
  const [lines, log] = useLog();
  const [flow, pkts] = useFlow();

  const nodes: Node[] = [
    { id: "web", x: 80, y: 115, label: "Web", sub: "navegador", icon: "globe", color: C.blue, w: 116 },
    { id: "movil", x: 80, y: 275, label: "Móvil", sub: "iOS / Android", icon: "user", color: C.blue, w: 116 },
    { id: "gw", x: 270, y: 195, label: "API Gateway", sub: "api.tienda.com", icon: "route", color: C.accent, w: 146, h: 56 },
    { id: "usuarios", x: 485, y: 52, label: "usuarios-1", sub: "10.0.1.4:8080", icon: "user", color: "#0ea5e9", w: 140 },
    { id: "reg", x: 680, y: 195, label: "Registro", sub: "Consul / Eureka", icon: "book", color: C.teal, w: 132 },
    ...inst.map((c, i) => ({ id: c.id, x: 485, y: 140 + i * 58, label: `catálogo-${c.n}`, sub: !c.up ? "sin latidos" : !c.reg ? "registrando…" : `10.0.2.${10 + c.n} · ${c.hits} atendidas`, icon: "package", color: CAT, w: 150, h: 46 }) as Node),
  ];
  const at: NodeMap = Object.fromEntries(nodes.map((n) => [n.id, { x: n.x, y: n.y }]));
  const by = Object.fromEntries(nodes.map((n) => [n.id, n]));

  const bump = (k: keyof typeof stats) => setStats((s) => ({ ...s, [k]: s[k] + 1 }));

  const request = async (f: Flow, client: string, opts: { noToken?: boolean; burst?: boolean } = {}) => {
    await f.send(client, "gw", { ms: 520, label: opts.noToken ? "sin token" : undefined, color: opts.noToken ? C.yellow : C.accent });
    if (auth && opts.noToken) {
      f.ping("gw", C.red);
      log(`gateway: ${client} sin token → 401 (nunca llega a los servicios)`, "bad");
      bump("e401");
      return f.send("gw", client, { ms: 520, color: C.red, label: "401" });
    }
    if (limit && opts.burst && rr.current.burst > 3) {
      f.ping("gw", C.yellow);
      bump("e429");
      return f.send("gw", client, { ms: 480, color: C.yellow, label: "429" });
    }
    const toCat = Math.random() < 0.72;
    if (toCat && cache && Math.random() < 0.6) {
      f.ping("gw", C.green);
      bump("hit");
      return f.send("gw", client, { ms: 520, color: C.green, label: "HIT" });
    }
    let target = "usuarios";
    if (toCat) {
      // round-robin entre las instancias registradas
      const pool = inst.filter((c) => c.reg);
      if (!pool.length) {
        log("gateway: no hay instancias de catálogo registradas → 503", "bad");
        return f.send("gw", client, { ms: 520, color: C.red, label: "503" });
      }
      let pickd = pool[rr.current.n++ % pool.length];
      if (!pickd.up) {
        await f.send("gw", pickd.id, { ms: 480, until: 0.8 });
        f.ping(pickd.id, C.red);
        log(`gateway: catálogo-${pickd.n} no responde → reintento en otra instancia`, "warn");
        bump("retry");
        await f.send(pickd.id, "gw", { ms: 380, from: 0.2, color: C.red });
        const alive = pool.filter((c) => c.up);
        if (!alive.length) return f.send("gw", client, { ms: 520, color: C.red, label: "503" });
        pickd = alive[rr.current.n++ % alive.length];
      }
      target = pickd.id;
      setInst((xs) => xs.map((c) => (c.id === target ? { ...c, hits: c.hits + 1 } : c)));
    }
    await f.send("gw", target, { ms: 480 });
    f.ping(target, target === "usuarios" ? "#0ea5e9" : CAT);
    await f.sleep(120);
    await f.send(target, "gw", { ms: 460, color: C.green });
    bump("ok");
    await f.send("gw", client, { ms: 520, color: C.green, label: "200" });
  };

  useLoop(flow, "traffic", async (f) => {
    const client = Math.random() < 0.5 ? "web" : "movil";
    void once(() => request(f, client, { noToken: Math.random() < 0.18 }));
    await f.sleep(520);
  });
  useLoop(flow, "heartbeats", async (f) => {
    for (const c of inst) if (c.up) f.fire(c.id, "reg", { ms: 900, r: 3, color: C.teal });
    await f.sleep(1600);
  });

  const burst = () => {
    rr.current.burst = 0;
    log(`ráfaga: 12 peticiones de la app móvil en 1 segundo${limit ? " (límite: 4 por segundo)" : ""}`, "accent");
    for (let i = 0; i < 12; i++) {
      setTimeout(() => {
        rr.current.burst++;
        void once(() => request(flow, "movil", { burst: true }));
      }, i * 80);
    }
  };

  const addInst = () => {
    if (inst.length >= 4) return;
    const n = ++rr.current.seq;
    const id = `c${n}`;
    setInst((xs) => [...xs, { id, n, up: true, reg: false, hits: 0 }]);
    log(`catálogo-${n} arranca y se anuncia en el registro…`, "accent");
    setTimeout(() => {
      flow.fire(id, "reg", { ms: 800, r: 4, color: C.teal, label: "registro" });
      setTimeout(() => {
        setInst((xs) => xs.map((c) => (c.id === id ? { ...c, reg: true } : c)));
        log(`registro: catálogo-${n} disponible; el gateway ya le envía tráfico`, "good");
      }, 820);
    }, 500);
  };

  const kill = () => {
    const victim = inst.find((c) => c.up);
    if (!victim) return;
    setInst((xs) => xs.map((c) => (c.id === victim.id ? { ...c, up: false } : c)));
    log(`💥 catálogo-${victim.n} se cayó (pero sigue en el registro)`, "bad");
    setTimeout(() => {
      setInst((xs) => xs.filter((c) => c.id !== victim.id));
      log(`registro: catálogo-${victim.n} dejó de enviar latidos → eliminada`, "warn");
    }, 4200);
  };

  const removeInst = () => {
    if (inst.length <= 1) return;
    const last = inst[inst.length - 1];
    setInst((xs) => xs.filter((c) => c.id !== last.id));
    log(`catálogo-${last.n} se apagó ordenadamente y se dio de baja`, "dim");
  };

  return (
    <div className="space-y-4">
      <Lead>
        Los clientes no deberían conocer decenas de servicios ni sus direcciones. El <b className="text-ctp-text">API Gateway</b> es la única puerta de entrada: autentica, limita, cachea y enruta. Detrás, cada servicio puede tener varias <b className="text-ctp-text">instancias</b> que aparecen y desaparecen; el <b className="text-ctp-text">registro de servicios</b> sabe en todo momento cuáles están vivas.
      </Lead>

      <div className="flex flex-wrap gap-2">
        <Toggle on={auth} onChange={setAuth}>
          Autenticación
        </Toggle>
        <Toggle on={limit} onChange={setLimit}>
          Límite de peticiones
        </Toggle>
        <Toggle on={cache} onChange={setCache}>
          Caché de catálogo
        </Toggle>
      </div>

      <Scene w={780} h={390} label="API Gateway con balanceo y registro de servicios">
        <Wire a={at.web} b={at.gw} />
        <Wire a={at.movil} b={at.gw} />
        <Wire a={at.gw} b={at.usuarios} />
        {inst.map((c) => (
          <g key={c.id}>
            <Wire a={at.gw} b={at[c.id]} color={c.reg ? tint(CAT, 50) : tint(C.text, 12)} dash={!c.reg} />
            <Wire a={at[c.id]} b={at.reg} color={tint(C.teal, 30)} dash />
          </g>
        ))}
        <Wire a={at.usuarios} b={at.reg} color={tint(C.teal, 30)} dash />
        <rect x={398} y={110} width={174} height={inst.length * 58 + 2} rx={16} fill="none" stroke={tint(CAT, 35)} strokeDasharray="4 4" style={{ transition: "height .5s" }} />
        <text x={485} y={inst.length * 58 + 128} textAnchor="middle" fontSize={10.5} fill={CAT} fontWeight={650}>
          servicio catálogo · round-robin
        </text>
        <Packets pkts={pkts} at={at} />
        <Svc n={by.web} />
        <Svc n={by.movil} />
        <Svc n={by.gw} hot badge={[auth && "auth", limit && "límite", cache && "caché"].filter(Boolean).join(" · ") || "solo enruta"} />
        <Svc n={by.usuarios} />
        <Svc n={by.reg} badge={`${inst.filter((c) => c.reg).length + 1} instancias vivas`} badgeColor={C.teal} />
        {inst.map((c) => (
          <Svc key={c.id} n={by[c.id]} state={!c.up ? "down" : !c.reg ? "new" : "ok"} dim={!c.reg && c.up} />
        ))}
      </Scene>

      <div className="flex flex-wrap gap-2">
        <Btn icon="plus" onClick={addInst} disabled={inst.length >= 4}>
          Agregar instancia
        </Btn>
        <Btn icon="minus" onClick={removeInst} disabled={inst.length <= 1}>
          Quitar instancia
        </Btn>
        <Btn icon="bolt" onClick={kill} disabled={!inst.some((c) => c.up)}>
          Tumbar una instancia
        </Btn>
        <Btn icon="pulse" onClick={burst}>
          Ráfaga de tráfico
        </Btn>
      </div>

      <div className="grid grid-cols-2 gap-2 @2xl:grid-cols-5">
        <Stat label="Atendidas (200)" value={stats.ok} tone="good" />
        <Stat label="Rechazadas 401" value={stats.e401} tone={stats.e401 ? "bad" : "text"} />
        <Stat label="Limitadas 429" value={stats.e429} tone={stats.e429 ? "warn" : "text"} />
        <Stat label="Desde caché" value={stats.hit} tone={stats.hit ? "accent" : "text"} />
        <Stat label="Reintentos" value={stats.retry} tone={stats.retry ? "warn" : "text"} />
      </div>
      <Log lines={lines} title="Bitácora del gateway y del registro" height="h-28" empty="Prueba los botones: agrega o tumba una instancia, lanza una ráfaga…" />

      <H>Lo que hace un gateway</H>
      <div className="grid gap-3 @3xl:grid-cols-2">
        <Idea icon="route" title="Enrutamiento">
          <span className="font-mono text-[11.5px]">/api/productos → catálogo</span>, <span className="font-mono text-[11.5px]">/api/pedidos → pedidos</span>. El cliente ve una sola API; los servicios pueden moverse sin que se entere.
        </Idea>
        <Idea icon="lock" title="Seguridad en el borde">
          Valida tokens (JWT, OAuth) una vez, en la entrada. Las peticiones inválidas nunca gastan recursos de los servicios.
        </Idea>
        <Idea icon="filter" title="Límites y cuotas">
          Protege el sistema de abusos y picos: cada cliente tiene N peticiones por segundo; el resto recibe 429.
        </Idea>
        <Idea icon="layers" title="Agregación y BFF">
          Puede combinar respuestas de varios servicios en una. Con <b>Backend for Frontend</b> hay un gateway a la medida de cada cliente (web, móvil).
        </Idea>
      </div>
      <Note tone="teal" title="Descubrimiento de servicios">
        Las instancias nacen y mueren (autoescalado, despliegues, fallos), así que sus IPs cambian. Cada instancia se <b>registra</b> al arrancar y envía <b>latidos</b>; si deja de hacerlo, el registro la saca y el balanceador deja de enviarle tráfico. En Kubernetes esto lo hacen los <i>Services</i> y el DNS interno.
      </Note>
      <Note tone="warn" title="Cuidado">
        El gateway no debe tener lógica de negocio (se vuelve un monolito nuevo) y es un punto único de falla: despliégalo con varias réplicas.
      </Note>
    </div>
  );
}

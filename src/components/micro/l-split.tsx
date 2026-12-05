"use client";

import { useState } from "react";
import { Btn, C, Chips, H, Idea, Lead, Note, Packets, Scene, Stat, tint, useFlow, useLoop, pick, type NodeMap } from "./kit";

/** Lección 2: cómo trazar los límites entre servicios. */

type Mode = "mono" | "dominio" | "capas" | "nano";
type Dom = "id" | "cat" | "ped" | "pag" | "log" | "not";

const DOMS: { id: Dom; label: string; color: string }[] = [
  { id: "id", label: "Identidad", color: "#0ea5e9" },
  { id: "cat", label: "Catálogo", color: "#8b5cf6" },
  { id: "ped", label: "Pedidos", color: "#10b981" },
  { id: "pag", label: "Pagos", color: "#f59e0b" },
  { id: "log", label: "Logística", color: "#ef4444" },
  { id: "not", label: "Notificaciones", color: "#ec4899" },
];
const DC = Object.fromEntries(DOMS.map((d) => [d.id, d.color])) as Record<Dom, string>;

const CAPS: { id: string; label: string; dom: Dom }[] = [
  { id: "registro", label: "Registrarse", dom: "id" },
  { id: "login", label: "Iniciar sesión", dom: "id" },
  { id: "perfil", label: "Perfil", dom: "id" },
  { id: "productos", label: "Ver productos", dom: "cat" },
  { id: "buscar", label: "Buscar", dom: "cat" },
  { id: "resenas", label: "Reseñas", dom: "cat" },
  { id: "carrito", label: "Carrito", dom: "ped" },
  { id: "pedido", label: "Crear pedido", dom: "ped" },
  { id: "historial", label: "Historial", dom: "ped" },
  { id: "cobrar", label: "Cobrar", dom: "pag" },
  { id: "reembolso", label: "Reembolsar", dom: "pag" },
  { id: "envio", label: "Calcular envío", dom: "log" },
  { id: "rastreo", label: "Rastrear", dom: "log" },
  { id: "email", label: "Email", dom: "not" },
  { id: "push", label: "Push", dom: "not" },
  { id: "factura", label: "Facturar", dom: "pag" },
];

const W = 760;
const HGT = 390;
const CW = 112;
const CHH = 24;

// Burbujas de dominio
const BUB = DOMS.map((d, i) => ({ ...d, x: 30 + (i % 3) * 240, y: 30 + Math.floor(i / 3) * 180, w: 220, h: 160 }));
const LAYERS = [
  { label: "Servicio de interfaz", sub: "todas las pantallas", y: 30 },
  { label: "Servicio de lógica", sub: "todas las reglas", y: 140 },
  { label: "Servicio de datos", sub: "todas las tablas", y: 280 },
];

function posOf(mode: Mode): NodeMap {
  const out: NodeMap = {};
  if (mode === "dominio") {
    for (const b of BUB) {
      const caps = CAPS.filter((c) => c.dom === b.id);
      caps.forEach((c, i) => (out[c.id] = { x: b.x + b.w / 2, y: b.y + 60 + i * 32 }));
      out[`b_${b.id}`] = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    }
  } else if (mode === "capas") {
    CAPS.forEach((c, i) => (out[c.id] = { x: 85 + (i % 8) * 84, y: 190 + Math.floor(i / 8) * 34 }));
  } else if (mode === "nano") {
    CAPS.forEach((c, i) => (out[c.id] = { x: 95 + (i % 4) * 190, y: 52 + Math.floor(i / 4) * 92 }));
  } else {
    CAPS.forEach((c, i) => (out[c.id] = { x: 140 + (i % 4) * 160, y: 110 + Math.floor(i / 4) * 52 }));
  }
  return out;
}

// Llamadas entre nanoservicios (cada una es tráfico de red)
const NANO_CALLS: [string, string][] = [
  ["login", "perfil"], ["registro", "login"], ["registro", "email"], ["productos", "buscar"], ["productos", "resenas"], ["carrito", "productos"], ["carrito", "pedido"],
  ["pedido", "cobrar"], ["pedido", "envio"], ["pedido", "historial"], ["cobrar", "factura"], ["factura", "email"], ["envio", "rastreo"], ["rastreo", "push"],
  ["reembolso", "cobrar"], ["historial", "perfil"], ["pedido", "login"], ["resenas", "perfil"], ["carrito", "envio"], ["reembolso", "email"],
];
const DOM_CALLS: [Dom, Dom][] = [["ped", "pag"], ["ped", "log"], ["pag", "not"], ["log", "not"], ["ped", "cat"], ["id", "not"]];

const CHANGES = [
  { id: "cupon", label: "Agregar cupones de descuento", caps: ["carrito", "pedido", "cobrar", "factura"] },
  { id: "pago", label: "Nuevo método de pago", caps: ["cobrar", "reembolso"] },
  { id: "rastreo", label: "Rastreo en tiempo real", caps: ["rastreo", "push"] },
];

export function LessonSplit() {
  const [mode, setMode] = useState<Mode>("mono");
  const [change, setChange] = useState<number | null>(null);
  const [flow, pkts] = useFlow();
  const at = posOf(mode);

  useLoop(flow, mode, async (f) => {
    if (mode === "nano") {
      const [a, b] = pick(NANO_CALLS);
      f.fire(a, b, { ms: 650, r: 3.5, color: DC[CAPS.find((c) => c.id === a)!.dom] });
      await f.sleep(110);
    } else if (mode === "dominio") {
      const [a, b] = pick(DOM_CALLS);
      f.fire(`b_${a}`, `b_${b}`, { ms: 1100, r: 4.5, color: DC[a] });
      await f.sleep(700);
    } else await f.sleep(1000);
  });

  const ch = change === null ? null : CHANGES[change];
  const touchedCaps = new Set(ch?.caps ?? []);
  const touchedDoms = new Set(CAPS.filter((c) => touchedCaps.has(c.id)).map((c) => c.dom));
  const impact = !ch
    ? null
    : mode === "mono"
      ? { svcs: 1, teams: "todos", deploy: "toda la app", tone: "warn" as const }
      : mode === "dominio"
        ? { svcs: touchedDoms.size, teams: String(touchedDoms.size), deploy: `${touchedDoms.size} servicio${touchedDoms.size > 1 ? "s" : ""}`, tone: "good" as const }
        : mode === "capas"
          ? { svcs: 3, teams: "3 (todos)", deploy: "los 3 servicios", tone: "bad" as const }
          : { svcs: touchedCaps.size, teams: String(touchedCaps.size), deploy: `${touchedCaps.size} servicios`, tone: "bad" as const };
  const netCalls = mode === "nano" ? NANO_CALLS.length : mode === "dominio" ? DOM_CALLS.length : mode === "capas" ? 2 : 0;

  const verdict: Record<Mode, { tone: "hl" | "good" | "bad" | "warn"; title: string; text: string }> = {
    mono: { tone: "hl", title: "Todo junto", text: "Sin límites, cualquier código puede llamar a cualquier otro. Funciona al principio; con el tiempo todo depende de todo." },
    dominio: { tone: "good", title: "Por capacidad de negocio ✓", text: "Cada servicio agrupa lo que cambia junto (alta cohesión) y habla poco con los demás (bajo acoplamiento). Un equipo puede ser dueño de un dominio completo." },
    capas: { tone: "bad", title: "Por capa técnica ✗", text: "Parece ordenado, pero cualquier funcionalidad nueva obliga a tocar interfaz, lógica y datos a la vez: tres servicios, tres equipos y un despliegue coordinado. Es un monolito partido en rebanadas." },
    nano: { tone: "bad", title: "Demasiado fino: nanoservicios ✗", text: "Un servicio por función crea una telaraña de llamadas de red. Cada petición salta por muchos servicios: más latencia, más puntos de falla y cambios que siempre tocan varios." },
  };

  return (
    <div className="space-y-4">
      <Lead>
        La decisión más importante no es la tecnología: es <b className="text-ctp-text">dónde cortar</b>. Un buen corte junta lo que cambia junto y separa lo que cambia por motivos distintos. Mira las mismas 16 funciones de una tienda organizadas de cuatro formas, y simula un cambio del negocio.
      </Lead>

      <Chips<Mode>
        value={mode}
        onChange={setMode}
        options={[
          { id: "mono", label: "Sin dividir" },
          { id: "dominio", label: "Por dominio" },
          { id: "capas", label: "Por capa técnica" },
          { id: "nano", label: "Demasiado fino" },
        ]}
      />

      <Scene w={W} h={HGT} label="Formas de dividir un sistema">
        {/* Contenedores de cada modo */}
        <g style={{ opacity: mode === "mono" ? 1 : 0, transition: "opacity .5s" }}>
          <rect x={50} y={60} width={660} height={250} rx={22} fill={tint(C.accent, 5)} stroke={tint(C.accent, 40)} strokeDasharray="6 4" strokeWidth={1.5} />
          <text x={72} y={86} fontSize={12} fontWeight={700} fill={C.accent}>
            Aplicación única
          </text>
        </g>
        <g style={{ opacity: mode === "dominio" ? 1 : 0, transition: "opacity .5s" }}>
          {BUB.map((b) => {
            const hot = mode === "dominio" && touchedDoms.has(b.id);
            return (
              <g key={b.id}>
                <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={20} fill={tint(b.color, hot ? 14 : 7)} stroke={hot ? b.color : tint(b.color, 45)} strokeWidth={hot ? 2.2 : 1.3} style={{ transition: "all .4s" }} className={hot ? "lrn-pulse" : undefined} />
                <text x={b.x + 16} y={b.y + 26} fontSize={12.5} fontWeight={700} fill={b.color}>
                  {b.label}
                </text>
                <text x={b.x + b.w - 14} y={b.y + 26} fontSize={10} textAnchor="end" fill={C.muted}>
                  1 servicio · 1 equipo
                </text>
              </g>
            );
          })}
        </g>
        <g style={{ opacity: mode === "capas" ? 1 : 0, transition: "opacity .5s" }}>
          {LAYERS.map((l) => (
            <g key={l.label}>
              <rect x={30} y={l.y} width={700} height={l.y === 140 ? 120 : 80} rx={18} fill={tint(C.blue, ch && mode === "capas" ? 12 : 6)} stroke={ch && mode === "capas" ? C.red : tint(C.blue, 40)} strokeWidth={ch && mode === "capas" ? 2 : 1.3} className={ch && mode === "capas" ? "lrn-pulse" : undefined} />
              <text x={50} y={l.y + 26} fontSize={12.5} fontWeight={700} fill={C.blue}>
                {l.label}
              </text>
              <text x={710} y={l.y + 26} fontSize={10.5} textAnchor="end" fill={C.muted}>
                {l.sub}
              </text>
            </g>
          ))}
          {[110, 260].map((y) => (
            <path key={y} d={`M380 ${y}v20`} stroke={C.muted} strokeWidth={1.5} />
          ))}
        </g>
        {mode === "nano" &&
          NANO_CALLS.map(([a, b], i) => (
            <line key={i} x1={at[a].x} y1={at[a].y} x2={at[b].x} y2={at[b].y} stroke={tint(C.text, 18)} strokeWidth={1} className="lrn-in" />
          ))}

        <Packets pkts={pkts} at={at} />

        {CAPS.map((c) => {
          const p = at[c.id];
          const hot = touchedCaps.has(c.id);
          const box = mode === "nano";
          const w = box ? 132 : CW;
          return (
            <g key={c.id} style={{ transform: `translate(${p.x}px, ${p.y}px)`, transition: "transform .9s cubic-bezier(.16,1,.3,1)" }}>
              {hot && <rect x={-w / 2 - 4} y={-CHH / 2 - 4} width={w + 8} height={CHH + 8} rx={box ? 10 : 16} fill="none" stroke={C.red} strokeWidth={2} className="lrn-pulse" />}
              <rect x={-w / 2} y={-CHH / 2} width={w} height={CHH} rx={box ? 7 : 12} fill={box ? C.card : tint(DC[c.dom], 15)} stroke={box ? DC[c.dom] : tint(DC[c.dom], 40)} strokeWidth={box ? 1.4 : 1} style={{ transition: "all .5s" }} />
              {box && <circle cx={-w / 2 + 11} cy={0} r={3.5} fill={DC[c.dom]} />}
              <text x={box ? 6 : 0} y={4} fontSize={10.5} fontWeight={600} textAnchor="middle" fill={C.text}>
                {c.label}
              </text>
            </g>
          );
        })}
      </Scene>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[12.5px] font-semibold text-ctp-text">Simula un cambio del negocio:</span>
        {CHANGES.map((c, i) => (
          <Btn key={c.id} active={change === i} onClick={() => setChange(change === i ? null : i)}>
            {c.label}
          </Btn>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2 @2xl:grid-cols-4">
        <Stat label="Servicios a cambiar" value={impact ? impact.svcs : "—"} tone={impact?.tone === "good" ? "good" : impact ? "bad" : "text"} />
        <Stat label="Equipos que coordinar" value={impact ? impact.teams : "—"} tone={impact?.tone === "good" ? "good" : impact ? "bad" : "text"} />
        <Stat label="Hay que desplegar" value={impact ? impact.deploy : "—"} tone={impact?.tone === "good" ? "good" : impact?.tone === "warn" ? "warn" : impact ? "bad" : "text"} />
        <Stat label="Tipos de llamada por red" value={netCalls} tone={netCalls > 10 ? "bad" : "text"} />
      </div>

      <Note tone={verdict[mode].tone} title={verdict[mode].title}>
        {verdict[mode].text}
      </Note>

      <H>Cómo encontrar buenos límites</H>
      <div className="grid gap-3 @3xl:grid-cols-2">
        <Idea icon="grid" title="Contextos delimitados (DDD)">
          Divide por <b>capacidades del negocio</b> (pagos, catálogo, logística), no por tablas ni por capas. Pregunta a la gente del negocio cómo nombra cada área: ese vocabulario marca los límites.
        </Idea>
        <Idea icon="link" title="Alta cohesión, bajo acoplamiento">
          Lo que cambia junto, va junto. Si dos servicios siempre se despliegan a la vez o se llaman a cada rato, probablemente son uno solo.
        </Idea>
        <Idea icon="database" title="Cada servicio es dueño de sus datos">
          Nadie más lee ni escribe su base de datos. Si otro servicio necesita esos datos, los pide por su API o escucha sus eventos.
        </Idea>
        <Idea icon="user" title="Ley de Conway">
          «Los sistemas copian la estructura de comunicación de la organización que los crea». Diseña equipos y servicios juntos: un equipo pequeño por servicio.
        </Idea>
      </div>

      <H>Una misma palabra, dos significados</H>
      <Lead>
        En cada contexto un concepto tiene solo los datos que le importan. «Producto» no es la misma cosa para Catálogo que para Logística, y está bien: no compartas un modelo gigante.
      </Lead>
      <div className="grid gap-3 @2xl:grid-cols-2">
        {[
          { ctx: "Catálogo", color: DC.cat, fields: ["nombre", "descripción", "fotos", "precio", "categoría", "reseñas"] },
          { ctx: "Logística", color: DC.log, fields: ["sku", "peso", "dimensiones", "bodega", "es_frágil"] },
        ].map((x, i) => (
          <div key={x.ctx} className="animate-rise rounded-2xl border p-3.5" style={{ borderColor: tint(x.color, 40), background: tint(x.color, 5), animationDelay: `${i * 90}ms` }}>
            <p className="text-[11px] font-semibold tracking-wide uppercase" style={{ color: x.color }}>
              Contexto {x.ctx}
            </p>
            <p className="mt-1 font-mono text-[13px] font-semibold text-ctp-text">Producto</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {x.fields.map((f) => (
                <span key={f} className="rounded-md bg-fg/[0.06] px-2 py-0.5 font-mono text-[11.5px] text-ctp-subtext1">
                  {f}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      <Note tone="teal" title="¿Es un buen límite? Hazte estas preguntas">
        ¿Se puede desplegar solo, sin coordinar con otros? · ¿Un solo equipo lo entiende y lo mantiene? · ¿Tiene sus propios datos? · ¿Una petición típica lo resuelve sin llamar a 5 servicios más? · ¿Su nombre lo entiende alguien del negocio?
      </Note>
    </div>
  );
}

"use client";

import { useState } from "react";
import { Icon, type IconName } from "@/components/ui/icons";
import { Btn, C, H, Lead, Note, Packets, Scene, Svc, tint, useFlow, useLoop, Wire, pick, type NodeMap } from "./kit";

/** Lección 9: catálogo de patrones y antipatrones, con la migración strangler fig animada. */

const MODS = [
  { id: "catalogo", label: "Catálogo", icon: "package", color: "#8b5cf6", path: "/productos" },
  { id: "pagos", label: "Pagos", icon: "card", color: "#f59e0b", path: "/pagos" },
  { id: "envios", label: "Envíos", icon: "truck", color: "#ef4444", path: "/envios" },
  { id: "usuarios", label: "Usuarios", icon: "user", color: "#0ea5e9", path: "/usuarios" },
] as const;

const PATTERNS: { icon: IconName; name: string; problem: string; solution: string; color: string }[] = [
  { icon: "route", name: "API Gateway", color: C.accent, problem: "Los clientes tendrían que conocer y llamar a decenas de servicios.", solution: "Una sola entrada que enruta, autentica, limita y cachea." },
  { icon: "user", name: "Backend for Frontend", color: "#0ea5e9", problem: "La web y el móvil necesitan datos distintos y un gateway genérico no le sirve bien a ninguno.", solution: "Un backend pequeño por tipo de cliente, mantenido por el equipo de ese cliente." },
  { icon: "book", name: "Service discovery", color: "#14b8a6", problem: "Las instancias cambian de IP al escalar o reiniciarse.", solution: "Un registro (o el DNS de Kubernetes) dice dónde está cada servicio ahora." },
  { icon: "shield", name: "Circuit breaker", color: "#ef4444", problem: "Un servicio lento arrastra a quienes lo llaman (falla en cascada).", solution: "Tras varios fallos, corta las llamadas y responde con un plan B hasta que se recupere." },
  { icon: "undo", name: "Saga", color: "#10b981", problem: "No hay transacciones entre bases de datos de distintos servicios.", solution: "Pasos locales encadenados con compensaciones si algo falla." },
  { icon: "inbox", name: "Transactional outbox", color: "#f59e0b", problem: "Guardar en la BD y publicar el evento pueden fallar por separado.", solution: "Escribir el evento en una tabla outbox en la misma transacción y publicarlo después." },
  { icon: "layers", name: "CQRS", color: "#8b5cf6", problem: "Las consultas necesitan datos de varios servicios y son lentas.", solution: "Separar escrituras de lecturas: una vista de lectura alimentada por eventos." },
  { icon: "calendar", name: "Event sourcing", color: "#ec4899", problem: "Necesitas auditoría completa o reconstruir el estado de cualquier momento.", solution: "Guardar la secuencia de eventos en vez del estado actual; el estado se deriva." },
  { icon: "nodes", name: "Sidecar / service mesh", color: "#64748b", problem: "Cada servicio reimplementa TLS, reintentos y métricas.", solution: "Un proxy junto a cada servicio se encarga de eso, sin tocar el código." },
  { icon: "filter", name: "Anti-corruption layer", color: "#0ea5e9", problem: "Un sistema viejo o externo tiene un modelo confuso que «contamina» el tuyo.", solution: "Una capa traductora entre ambos modelos, en el borde de tu servicio." },
];

const ANTI: { name: string; sign: string; fix: string }[] = [
  { name: "Monolito distribuido", sign: "Hay que desplegar varios servicios juntos para cualquier cambio.", fix: "Revisa los límites: junta lo que cambia junto; comunica por eventos y contratos estables." },
  { name: "Base de datos compartida", sign: "Varios servicios leen y escriben las mismas tablas.", fix: "Un dueño por dato; los demás usan su API o sus eventos." },
  { name: "Nanoservicios", sign: "Un servicio por función; cada petición hace 10 saltos de red.", fix: "Agrupa por capacidad de negocio. Un servicio = un equipo." },
  { name: "Cadenas síncronas largas", sign: "A llama a B, que llama a C, que llama a D… y la latencia y los fallos se suman.", fix: "Eventos asíncronos, datos replicados localmente, menos saltos." },
  { name: "Librería compartida gigante", sign: "Un «common» con lógica de negocio que todos importan y nadie puede cambiar.", fix: "Comparte solo utilidades técnicas pequeñas; duplica un poco antes que acoplar mucho." },
  { name: "Microservicios desde el día uno", sign: "Un equipo de tres personas mantiene quince servicios y su infraestructura.", fix: "Empieza con un monolito modular y extrae servicios cuando duela." },
  { name: "Volar a ciegas", sign: "Nadie sabe por qué una petición falló o dónde se fue el tiempo.", fix: "Trazas, logs con trace id y métricas desde el primer servicio." },
];

export function LessonPatterns() {
  return (
    <div className="space-y-4">
      <Lead>
        Casi ningún sistema nace con microservicios: se llega a ellos desde un monolito. El patrón más usado para migrar es el <b className="text-ctp-text">Strangler Fig</b> (higuera estranguladora): una fachada delante del monolito y, funcionalidad por funcionalidad, el tráfico pasa a servicios nuevos hasta que el monolito desaparece.
      </Lead>
      <Strangler />
      <H>Patrones que vas a encontrar en todas partes</H>
      <PatternGrid />
      <H>Antipatrones: cómo reconocerlos</H>
      <div className="space-y-2">
        {ANTI.map((a, i) => (
          <div key={a.name} className="grid animate-rise gap-1 rounded-2xl border border-[var(--win-line)] p-3 @3xl:grid-cols-[200px_1fr_1fr] @3xl:gap-3" style={{ animationDelay: `${i * 50}ms` }}>
            <p className="flex items-center gap-2 text-[13px] font-semibold text-ctp-red">
              <Icon name="x" className="size-4 shrink-0" />
              {a.name}
            </p>
            <p className="text-[12.5px] text-ctp-subtext1">
              <span className="font-semibold text-ctp-text">Síntoma: </span>
              {a.sign}
            </p>
            <p className="text-[12.5px] text-ctp-subtext1">
              <span className="font-semibold text-ctp-green">Remedio: </span>
              {a.fix}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function Strangler() {
  const [step, setStep] = useState(0);
  const [flow, pkts] = useFlow();
  const migrated = (i: number) => i < step;
  const remaining = MODS.filter((_, i) => !migrated(i));
  const gone = step >= MODS.length;

  const at: NodeMap = { cliente: { x: 75, y: 170 }, fachada: { x: 240, y: 170 }, mono: { x: 470, y: 250 } };
  MODS.forEach((m, i) => {
    at[m.id] = migrated(i) ? { x: 650, y: 45 + i * 62 } : { x: 470, y: 225 + remaining.findIndex((r) => r.id === m.id) * 0 };
  });
  // dentro del monolito, los módulos que quedan se ordenan en una grilla
  remaining.forEach((m, k) => (at[m.id] = { x: 408 + (k % 2) * 124, y: 232 + Math.floor(k / 2) * 52 }));

  useLoop(flow, "strangler", async (f) => {
    const m = pick([...MODS]);
    const i = MODS.findIndex((x) => x.id === m.id);
    const out = i < step;
    f.fire("cliente", "fachada", { ms: 450, r: 4, color: m.color });
    await f.sleep(450);
    f.fire("fachada", out ? m.id : gone ? "fachada" : m.id, { ms: 550, r: 4, color: m.color, label: m.path });
    await f.sleep(260);
  });

  const H_MONO = remaining.length ? 44 + Math.ceil(remaining.length / 2) * 52 : 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Btn primary icon="play" disabled={gone} onClick={() => setStep((s) => Math.min(MODS.length, s + 1))}>
          {gone ? "Migración completa" : `Migrar ${MODS[step].label}`}
        </Btn>
        <Btn icon="reset" onClick={() => setStep(0)} disabled={step === 0}>
          Volver al inicio
        </Btn>
        <div className="ml-auto flex items-center gap-1.5">
          {MODS.map((m, i) => (
            <span key={m.id} className={`h-1.5 w-8 rounded-full transition-colors duration-500 ${migrated(i) ? "bg-ctp-green" : "bg-fg/10"}`} />
          ))}
        </div>
      </div>
      <Scene w={760} h={330} label="Migración strangler fig">
        <Wire a={at.cliente} b={at.fachada} />
        {MODS.map((m, i) => migrated(i) && <Wire key={m.id} a={at.fachada} b={at[m.id]} color={tint(m.color, 50)} />)}
        {!gone && <Wire a={at.fachada} b={{ x: 340, y: 225 }} color={tint(C.text, 25)} />}
        {/* El monolito se encoge */}
        <g style={{ opacity: gone ? 0 : 1, transition: "opacity .6s" }}>
          <rect x={340} y={170} width={260} height={Math.max(H_MONO, 60)} rx={18} fill={tint("#64748b", 8)} stroke={tint("#64748b", 45)} strokeDasharray="6 4" strokeWidth={1.5} style={{ transition: "height .7s cubic-bezier(.16,1,.3,1)" }} />
          <text x={356} y={192} fontSize={11.5} fontWeight={700} fill="#64748b">
            Monolito legado · {remaining.length} módulo{remaining.length === 1 ? "" : "s"}
          </text>
        </g>
        {gone && (
          <text x={470} y={240} textAnchor="middle" fontSize={13} fontWeight={700} fill={C.green} className="lrn-in">
            ✓ Monolito retirado
          </text>
        )}
        <Packets pkts={pkts} at={at} />
        <Svc n={{ id: "cliente", ...at.cliente, label: "Clientes", icon: "globe", color: C.blue, w: 112 }} />
        <Svc n={{ id: "fachada", ...at.fachada, label: "Fachada", sub: "proxy / gateway", icon: "route", color: C.accent, w: 134, h: 54 }} hot />
        {MODS.map((m, i) => (
          <Svc key={m.id} n={{ id: m.id, ...at[m.id], label: m.label, sub: migrated(i) ? "microservicio" : "módulo", icon: m.icon, color: m.color, w: migrated(i) ? 150 : 116, h: migrated(i) ? 50 : 42 }} hot={i === step - 1} />
        ))}
      </Scene>
      <Note tone="teal" title={step === 0 ? "Paso 0: poner una fachada delante" : gone ? "Fin: el monolito se apaga" : `Paso ${step}: ${MODS[step - 1].label} ya es un servicio`}>
        {step === 0
          ? "Antes de mover nada, todo el tráfico pasa por una fachada (un proxy o el API Gateway). Los usuarios no notan nada, pero ahora puedes decidir ruta por ruta a dónde va cada petición."
          : gone
            ? "Todas las rutas apuntan a servicios nuevos y el monolito ya no recibe tráfico. Se migró sin un «gran rediseño» arriesgado: siempre hubo un sistema funcionando."
            : `La fachada ahora envía ${MODS[step - 1].path} al nuevo servicio; lo demás sigue yendo al monolito. Si algo sale mal, se revierte la ruta y listo. Empieza por lo que más valor da o lo que menos dependencias tiene.`}
      </Note>
    </div>
  );
}

function PatternGrid() {
  const [open, setOpen] = useState<string | null>(PATTERNS[0].name);
  return (
    <div className="grid gap-2 @2xl:grid-cols-2">
      {PATTERNS.map((p, i) => {
        const on = open === p.name;
        return (
          <button key={p.name} type="button" onClick={() => setOpen(on ? null : p.name)} className={`animate-rise rounded-2xl border p-3 text-left transition ${on ? "shadow-md" : "border-[var(--win-line)] hover:-translate-y-0.5 hover:shadow-md"}`} style={{ animationDelay: `${i * 35}ms`, borderColor: on ? p.color : undefined, background: on ? tint(p.color, 6) : undefined }}>
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg" style={{ background: tint(p.color, 15), color: p.color }}>
                <Icon name={p.icon} className="size-4" />
              </span>
              <span className="flex-1 text-[13px] font-semibold">{p.name}</span>
              <Icon name="chevron" className={`size-3.5 text-ctp-overlay1 transition-transform ${on ? "rotate-90" : ""}`} />
            </div>
            {on && (
              <div className="mt-2 grid animate-fade gap-1.5 text-[12.5px] leading-relaxed">
                <p className="text-ctp-subtext1">
                  <span className="font-semibold text-ctp-red">Problema: </span>
                  {p.problem}
                </p>
                <p className="text-ctp-subtext1">
                  <span className="font-semibold text-ctp-green">Solución: </span>
                  {p.solution}
                </p>
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
}

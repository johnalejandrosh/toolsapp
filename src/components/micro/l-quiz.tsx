"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icons";
import { Btn, Lead } from "./kit";

/** Lección 11: preguntas de repaso con explicación. */

const QS: { q: string; opts: string[]; ok: number; why: string }[] = [
  {
    q: "Tu equipo tiene 4 personas y un producto nuevo sin usuarios todavía. ¿Qué arquitectura conviene?",
    opts: ["Microservicios desde el inicio, para escalar después", "Un monolito modular bien organizado", "Un servicio por cada tabla de la base de datos"],
    ok: 1,
    why: "Los microservicios resuelven problemas de equipos grandes y escala. Al empezar, un monolito modular es más rápido de construir y se puede dividir después (strangler fig).",
  },
  {
    q: "¿Cuál es la mejor forma de definir los límites de los servicios?",
    opts: ["Por capa técnica: interfaz, lógica, datos", "Por capacidad del negocio (contextos delimitados)", "Un servicio por cada función"],
    ok: 1,
    why: "Dividir por dominio deja junto lo que cambia junto. Por capas, cada funcionalidad toca todos los servicios; por función, aparecen nanoservicios muy acoplados.",
  },
  {
    q: "Pedidos, Reportes y Facturación leen la tabla clientes directamente. ¿Qué problema hay?",
    opts: ["Ninguno, es más rápido", "Base de datos compartida: nadie puede cambiar el esquema sin romper a otros", "Que faltan índices"],
    ok: 1,
    why: "Cada servicio debe ser dueño de sus datos. Los demás los obtienen por su API o escuchando sus eventos, que son contratos estables.",
  },
  {
    q: "Al crear un pedido hay que avisar a Notificaciones, Analítica y Envíos. ¿Qué es más desacoplado?",
    opts: ["Pedidos llama por REST a los tres y espera", "Pedidos publica el evento PedidoCreado y cada uno se suscribe", "Los tres consultan la base de Pedidos cada minuto"],
    ok: 1,
    why: "Con eventos, Pedidos no conoce a sus consumidores: se pueden agregar nuevos sin tocarlo, y si uno está caído sus mensajes esperan en cola.",
  },
  {
    q: "Un broker garantiza entrega «al menos una vez». ¿Qué debes hacer en el consumidor?",
    opts: ["Nada, nunca llegan duplicados", "Hacerlo idempotente: detectar y descartar eventos repetidos", "Procesar todo dos veces por seguridad"],
    ok: 1,
    why: "Un mismo evento puede llegar más de una vez (reintentos, reinicios). Guardar el id de los eventos procesados evita cobrar o enviar dos veces.",
  },
  {
    q: "Pagos está lento y Checkout empieza a rechazar incluso «ver carrito». ¿Qué está pasando?",
    opts: ["Una falla en cascada: los hilos de Checkout quedaron esperando a Pagos", "Un ataque de denegación de servicio", "La base de datos del carrito se llenó"],
    ok: 0,
    why: "Sin timeouts ni circuit breaker, cada llamada lenta retiene recursos. Cuando se agotan, el servicio que llama también cae, aunque la petición no necesitara a Pagos.",
  },
  {
    q: "¿Qué hace un circuit breaker cuando está ABIERTO?",
    opts: ["Deja pasar todas las peticiones", "Falla al instante (o usa un plan B) sin llamar al servicio", "Reinicia el servicio caído"],
    ok: 1,
    why: "Abierto = corta las llamadas para no esperar ni sobrecargar al servicio enfermo. Pasado un tiempo, pasa a semiabierto y deja pasar una petición de prueba.",
  },
  {
    q: "Un pedido reservó stock y cobró, pero el envío falló. ¿Cómo se deshace en una saga?",
    opts: ["Con un ROLLBACK global", "Con compensaciones: reembolsar y liberar el stock, en orden inverso", "No se puede deshacer"],
    ok: 1,
    why: "No hay transacción entre servicios: cada paso tiene una acción que lo compensa, y la saga las ejecuta en orden inverso cuando algo falla.",
  },
  {
    q: "Una petición cruza 5 servicios y tarda 2 s. ¿Qué herramienta muestra dónde se va el tiempo?",
    opts: ["Las métricas de CPU", "El trazado distribuido (trazas con trace id)", "Leer los logs de cada servidor por separado"],
    ok: 1,
    why: "Una traza junta los spans de todos los servicios de una petición en una cascada: se ve de inmediato cuál es el cuello de botella.",
  },
  {
    q: "Quieres publicar v2 exponiendo al menor número de usuarios a un posible bug. ¿Qué estrategia usas?",
    opts: ["Big bang: apagar v1 y encender v2", "Canary: un % pequeño de tráfico a v2, subiéndolo si las métricas están sanas", "Desplegar un viernes por la noche"],
    ok: 1,
    why: "El canary limita el impacto: si v2 falla con el 10% del tráfico, el rollback automático deja al 90% sin enterarse.",
  },
];

export function LessonQuiz({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [end, setEnd] = useState(false);
  const q = QS[i];

  const answer = (k: number) => {
    if (pick !== null) return;
    setPick(k);
    if (k === q.ok) setScore((s) => s + 1);
  };
  const next = () => {
    if (i === QS.length - 1) {
      setEnd(true);
      onDone();
      return;
    }
    setI(i + 1);
    setPick(null);
  };

  if (end) {
    const pct = Math.round((score / QS.length) * 100);
    return (
      <div className="flex animate-pop flex-col items-center gap-3 rounded-3xl border border-[var(--win-line)] p-8 text-center">
        <span className={`grid size-16 place-items-center rounded-2xl text-white ${pct >= 70 ? "bg-ctp-green" : "bg-ctp-yellow"}`}>
          <Icon name={pct >= 70 ? "star" : "book"} className="size-8" />
        </span>
        <p className="text-[22px] font-semibold">
          {score} de {QS.length}
        </p>
        <p className="max-w-md text-[13px] text-ctp-subtext1">{pct === 100 ? "¡Perfecto! Ya piensas como un arquitecto de sistemas distribuidos." : pct >= 70 ? "¡Muy bien! Tienes claros los conceptos clave. Repasa las explicaciones de las que fallaste." : "Buen comienzo. Vuelve a las lecciones con las animaciones y prueba otra vez."}</p>
        <Btn
          primary
          icon="reset"
          onClick={() => {
            setI(0);
            setPick(null);
            setScore(0);
            setEnd(false);
          }}
        >
          Intentar de nuevo
        </Btn>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Lead>Diez preguntas para repasar todo. Cada respuesta trae su explicación.</Lead>
      <div className="flex items-center gap-1">
        {QS.map((_, k) => (
          <span key={k} className={`h-1.5 flex-1 rounded-full transition-colors duration-500 ${k < i ? "bg-ctp-green" : k === i ? "bg-accent" : "bg-fg/10"}`} />
        ))}
      </div>
      <div key={i} className="animate-rise space-y-3 rounded-3xl border border-[var(--win-line)] p-5">
        <p className="text-[11.5px] font-semibold text-accent">
          Pregunta {i + 1} de {QS.length}
        </p>
        <p className="text-[15px] leading-snug font-semibold">{q.q}</p>
        <div className="space-y-2">
          {q.opts.map((o, k) => {
            const chosen = pick === k;
            const right = pick !== null && k === q.ok;
            const wrong = chosen && k !== q.ok;
            return (
              <button
                key={o}
                type="button"
                onClick={() => answer(k)}
                disabled={pick !== null}
                className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-[13px] transition ${right ? "border-ctp-green bg-ctp-green/10" : wrong ? "lrn-shake border-ctp-red bg-ctp-red/10" : "border-[var(--win-line)] hover:border-accent/50 hover:bg-accent/5"} ${pick !== null && !right && !wrong ? "opacity-50" : ""}`}
              >
                <span className={`grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold ${right ? "bg-ctp-green text-white" : wrong ? "bg-ctp-red text-white" : "bg-fg/[0.07] text-ctp-overlay1"}`}>{right ? "✓" : wrong ? "✗" : String.fromCharCode(65 + k)}</span>
                {o}
              </button>
            );
          })}
        </div>
        {pick !== null && (
          <div className="animate-fade space-y-3">
            <p className={`rounded-xl px-3.5 py-2.5 text-[12.5px] leading-relaxed ${pick === q.ok ? "bg-ctp-green/10 text-ctp-text" : "bg-ctp-yellow/12 text-ctp-text"}`}>
              <b>{pick === q.ok ? "¡Correcto! " : "No exactamente. "}</b>
              {q.why}
            </p>
            <div className="flex justify-end">
              <Btn primary onClick={next}>
                {i === QS.length - 1 ? "Ver resultado" : "Siguiente pregunta"}
              </Btn>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

"use client";

import { openApp } from "@/components/os/events";
import { Logo } from "@/components/os/logo";
import { Icon, type IconName } from "@/components/ui/icons";

const TIPS: { icon: IconName; title: string; text: string }[] = [
  { icon: "search", title: "Inicio", text: "El logo de la isla o ⌘K / Ctrl+K: busca apps, atajos de tmux y comandos." },
  { icon: "layers", title: "Ventanas", text: "El botón de capas o Ctrl+Alt+W las muestra todas. Arrástralas a un borde para acoplarlas." },
  { icon: "terminal", title: "Terminal", text: "Ctrl+Alt+T abre un Alpine Linux real con tu tmux. “Probar” en Atajos le envía el atajo." },
  { icon: "palette", title: "Personaliza", text: "Tema, color de acento y fondo en Configuración. También puedes soltar una imagen en el escritorio." },
];

export function WelcomeApp() {
  return (
    <div className="flex min-h-full flex-col items-center px-8 py-8 text-center">
      <Logo size={52} className="animate-pop text-ctp-text" />
      <h1 className="mt-5 animate-rise text-2xl font-semibold tracking-tight">Bienvenido a toolbox OS</h1>
      <p className="mt-1 max-w-sm animate-rise text-sm text-ctp-overlay1 [animation-delay:60ms]">
        Un escritorio para las herramientas que vas necesitando. Cada tool es una aplicación.
      </p>

      <div className="mt-6 grid w-full max-w-lg gap-2 text-left @md:grid-cols-2">
        {TIPS.map((t, i) => (
          <div
            key={t.title}
            style={{ animationDelay: `${120 + i * 50}ms` }}
            className="flex animate-rise gap-3 rounded-2xl bg-fg/[0.04] p-3.5"
          >
            <Icon name={t.icon} className="mt-0.5 size-4 shrink-0 text-accent" />
            <div>
              <p className="text-[13px] font-medium">{t.title}</p>
              <p className="text-xs leading-relaxed text-ctp-overlay1">{t.text}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={() => openApp("terminal")}
          className="rounded-full bg-accent px-4 py-2 text-[13px] font-medium text-white transition hover:brightness-110 active:scale-95"
        >
          Abrir Terminal
        </button>
        <button
          type="button"
          onClick={() => openApp("atajos")}
          className="rounded-full bg-fg/[0.07] px-4 py-2 text-[13px] font-medium transition hover:bg-fg/[0.12] active:scale-95"
        >
          Ver atajos
        </button>
        <button
          type="button"
          onClick={() => openApp("configuracion")}
          className="rounded-full bg-fg/[0.07] px-4 py-2 text-[13px] font-medium transition hover:bg-fg/[0.12] active:scale-95"
        >
          Personalizar
        </button>
      </div>
    </div>
  );
}

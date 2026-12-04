import { Logo } from "./logo";

/** Pantalla de arranque (también es el fallback mientras carga el escritorio). */
export function BootScreen() {
  return (
    <div className="fixed inset-0 z-[2000] flex animate-fade flex-col items-center justify-center bg-[#0b0b0d] text-white">
      <Logo size={56} className="animate-pop" />
      <p className="mt-6 animate-rise text-[15px] font-medium tracking-[0.2em] text-white/80 uppercase [animation-delay:120ms]">toolbox</p>
      <div className="mt-10 h-[3px] w-40 overflow-hidden rounded-full bg-white/10">
        <span className="block h-full w-1/3 rounded-full bg-[var(--os-accent)]" style={{ animation: "boot-bar 1.1s ease-in-out infinite" }} />
      </div>
    </div>
  );
}

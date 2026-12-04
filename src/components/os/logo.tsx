/**
 * Marca de toolbox OS: cuadrícula 2×2 donde una pieza es un círculo
 * (las herramientas encajan; la que falta es la próxima que crees).
 */
export function Logo({ size = 24, className = "", accent = true }: { size?: number; className?: string; accent?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden>
      <rect x="2.5" y="2.5" width="8.5" height="8.5" rx="2.6" fill="currentColor" />
      <circle cx="17.25" cy="6.75" r="4.25" fill={accent ? "var(--os-accent)" : "currentColor"} />
      <rect x="2.5" y="13" width="8.5" height="8.5" rx="2.6" fill="currentColor" />
      <rect x="13" y="13" width="8.5" height="8.5" rx="2.6" fill="currentColor" opacity="0.4" />
    </svg>
  );
}

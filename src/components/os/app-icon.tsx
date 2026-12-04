import { Icon, type IconName } from "@/components/ui/icons";

/** Ícono de aplicación: baldosa suave teñida con el color de la app y glifo de línea. */
export function AppIcon({ icon, color, size = 48, className = "" }: { icon: IconName; color: string; size?: number; className?: string }) {
  return (
    <span
      className={`relative grid shrink-0 place-items-center rounded-[30%] ${className}`}
      style={{
        width: size,
        height: size,
        color,
        background: `linear-gradient(155deg, color-mix(in oklab, ${color} 26%, var(--color-ink)), color-mix(in oklab, ${color} 12%, var(--color-ink)))`,
        boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${color} 28%, transparent), 0 1px 2px rgb(0 0 0 / 0.12)`,
      }}
    >
      <Icon name={icon} style={{ width: size * 0.5, height: size * 0.5 }} strokeWidth={2} />
    </span>
  );
}

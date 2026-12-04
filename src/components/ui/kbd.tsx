type KbdProps = {
  children: React.ReactNode;
  size?: "sm" | "md";
  tone?: "default" | "prefix";
};

export function Kbd({ children, size = "md", tone = "default" }: KbdProps) {
  const sizes = size === "sm" ? "h-5 min-w-5 px-1.5 text-[11px]" : "h-7 min-w-7 px-2 text-[13px]";
  const tones =
    tone === "prefix"
      ? "bg-ctp-mauve/15 text-ctp-mauve border-ctp-mauve/30"
      : "bg-ctp-surface0/80 text-ctp-text border-fg/[0.06]";
  return (
    <kbd
      className={`keycap inline-flex items-center justify-center rounded-md border font-mono font-medium leading-none ${sizes} ${tones}`}
    >
      {children}
    </kbd>
  );
}

/** Secuencia completa: [⌃A] + teclas. */
export function KeyCombo({
  prefix,
  keys,
  size = "md",
}: {
  prefix?: boolean;
  keys: string[];
  size?: "sm" | "md";
}) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {prefix && (
        <>
          <span className="inline-flex gap-0.5">
            <Kbd size={size} tone="prefix">⌃</Kbd>
            <Kbd size={size} tone="prefix">A</Kbd>
          </span>
          <span className="text-[10px] text-ctp-overlay0">›</span>
        </>
      )}
      <span className="inline-flex gap-0.5">
        {keys.map((k, i) => (
          <Kbd key={i} size={size}>
            {k}
          </Kbd>
        ))}
      </span>
    </span>
  );
}

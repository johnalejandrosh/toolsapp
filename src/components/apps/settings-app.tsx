"use client";

import { useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { APPS } from "@/components/os/apps";
import { notify } from "@/components/os/events";
import {
  ACCENTS,
  checkImageUrl,
  setCustomWallpaper,
  setPref,
  setWallpaperFromFile,
  useCustomWallpaper,
  usePref,
  wallpaperProps,
  WALLPAPERS,
} from "@/components/os/prefs";
import type { OsData } from "@/components/os/types";
import { VERSIONS, versionHref, type Version } from "@/components/os/versions";
import { Icon, type IconName } from "@/components/ui/icons";
import { Logo } from "@/components/os/logo";
import { tmuxMeta } from "@/data/tmux";
import { Group, Row } from "./app-ui";

type Section = "apariencia" | "acerca";

const SECTIONS: { id: Section; label: string; icon: IconName }[] = [
  { id: "apariencia", label: "Apariencia", icon: "palette" },
  { id: "acerca", label: "Acerca de", icon: "info" },
];

/** Miniatura de una ventana para previsualizar el estilo claro/oscuro. */
function StylePreview({ mode }: { mode: "light" | "dark" }) {
  const wp = usePref("wallpaper");
  return (
    <div className={`wp-${wp} relative h-24 w-full overflow-hidden rounded-lg`}>
      <div
        className={`absolute top-4 left-5 h-16 w-28 overflow-hidden rounded-lg shadow-lg ${mode === "dark" ? "bg-[#1b1b1f]" : "bg-[#fcfcfd]"}`}
      >
        <div className={`h-3.5 ${mode === "dark" ? "bg-[#18181b]" : "bg-[#f5f5f7]"}`} />
        <div className="space-y-1 p-2">
          <div className={`h-1.5 w-16 rounded-full ${mode === "dark" ? "bg-white/25" : "bg-black/15"}`} />
          <div className="h-1.5 w-10 rounded-full bg-accent" />
        </div>
      </div>
    </div>
  );
}

export function SettingsApp({ data }: { data: OsData }) {
  const [section, setSection] = useState<Section>("apariencia");
  const theme = usePref("theme");
  const accent = usePref("accent");
  const wallpaper = usePref("wallpaper");
  const custom = useCustomWallpaper();
  const customWp = wallpaperProps("custom", custom);

  return (
    <div className="absolute inset-0 flex">
      {/* Barra lateral */}
      <nav className="hidden w-52 shrink-0 flex-col gap-0.5 border-r border-fg/[0.08] bg-ctp-mantle p-2 @lg:flex">
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSection(s.id)}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-left text-[13.5px] transition-colors ${
              section === s.id ? "bg-accent/12 font-medium text-accent" : "hover:bg-fg/[0.05]"
            }`}
          >
            <Icon name={s.icon} className="size-4" />
            {s.label}
          </button>
        ))}
      </nav>

      <div className="min-w-0 flex-1 overflow-auto">
        {/* Selector compacto para ventanas estrechas */}
        <div className="flex gap-1 border-b border-fg/[0.08] bg-ctp-mantle p-2 @lg:hidden">
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSection(s.id)}
              className={`rounded-md px-3 py-1 text-[13px] ${section === s.id ? "bg-fg/[0.1] font-medium" : "text-ctp-overlay1"}`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div key={section} className="mx-auto max-w-xl animate-fade px-6 py-6">
          {section === "apariencia" ? (
            <>
              <Group title="Estilo">
                <div className="grid grid-cols-2 gap-4 p-4">
                  {(["light", "dark"] as const).map((m) => (
                    <button key={m} type="button" onClick={() => setPref("theme", m)} className="group text-center">
                      <div
                        className={`rounded-xl p-1 ring-2 transition-all duration-200 ${
                          theme === m ? "ring-accent" : "ring-transparent group-hover:ring-fg/20"
                        }`}
                      >
                        <StylePreview mode={m} />
                      </div>
                      <p className="mt-2 text-[13px]">{m === "light" ? "Claro" : "Oscuro"}</p>
                    </button>
                  ))}
                </div>
              </Group>

              <InterfaceGroup />

              <Group title="Color">
                <div className="flex flex-wrap gap-3 p-4">
                  {ACCENTS.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      title={a.label}
                      aria-label={a.label}
                      onClick={() => setPref("accent", a.id)}
                      className="grid size-8 place-items-center rounded-full ring-offset-2 ring-offset-ctp-base transition-transform duration-200 ease-spring hover:scale-110 light:ring-offset-white"
                      style={{ background: a.color, boxShadow: accent === a.id ? `0 0 0 2px var(--color-ctp-base), 0 0 0 4px ${a.color}` : undefined }}
                    >
                      {accent === a.id && <Icon name="check" className="size-4 text-white" strokeWidth={3} />}
                    </button>
                  ))}
                </div>
              </Group>

              <Group title="Fondo de escritorio" description="Elige uno, sube tu imagen o arrástrala directamente al escritorio.">
                <div className="grid grid-cols-2 gap-3 p-4 @md:grid-cols-3">
                  {WALLPAPERS.map((w) => (
                    <WallpaperTile key={w.id} label={w.label} selected={wallpaper === w.id} onClick={() => setPref("wallpaper", w.id)}>
                      <div className={`wp-${w.id} aspect-video rounded-lg`} />
                    </WallpaperTile>
                  ))}
                  {custom && (
                    <WallpaperTile label="Personalizado" selected={wallpaper === "custom"} onClick={() => setPref("wallpaper", "custom")}>
                      <div className={`aspect-video rounded-lg ${customWp.className}`} style={customWp.style} />
                    </WallpaperTile>
                  )}
                </div>
                <CustomWallpaperControls />
              </Group>
            </>
          ) : (
            <>
              <div className="mb-8 flex flex-col items-center text-center">
                <Logo size={64} className="text-ctp-text" />
                <h2 className="mt-5 text-2xl font-semibold tracking-tight">toolbox OS</h2>
                <p className="text-sm text-ctp-overlay1">Tu caja de herramientas personal</p>
              </div>
              <Group>
                <Row title="Nombre del dispositivo">
                  <span className="max-w-[50%] truncate text-[13px] text-ctp-overlay1">{data.host}</span>
                </Row>
                <Row title="Versión">
                  <span className="text-[13px] text-ctp-overlay1">2.0</span>
                </Row>
                <Row title="Aplicaciones">
                  <span className="text-[13px] text-ctp-overlay1">{APPS.length}</span>
                </Row>
                <Row title="tmux">
                  <span className="text-[13px] text-ctp-overlay1">{tmuxMeta.version}</span>
                </Row>
                <Row title="Interfaz">
                  <span className="text-[13px] text-ctp-overlay1">Next.js 16 · React 19 · Tailwind 4</span>
                </Row>
                <Row title="Sesión">
                  <span className="text-[13px] text-ctp-overlay1">local · sin login</span>
                </Row>
              </Group>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function WallpaperTile({ label, selected, onClick, children }: { label: string; selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="group text-center">
      <div className={`rounded-xl p-1 ring-2 transition-all duration-200 ${selected ? "ring-accent" : "ring-transparent group-hover:ring-fg/20"}`}>
        {children}
      </div>
      <p className={`mt-1.5 text-xs ${selected ? "font-medium text-ctp-text" : "text-ctp-overlay1"}`}>{label}</p>
    </button>
  );
}

/** Subir imagen, usar una URL o un color sólido. */
function CustomWallpaperControls() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const custom = useCustomWallpaper();
  const color = custom?.type === "color" ? custom.value : "#2b2b2b";

  const fromFile = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    const ok = await setWallpaperFromFile(file);
    setBusy(false);
    notify(ok ? "Fondo de escritorio actualizado" : "No se pudo usar esa imagen");
  };

  const fromUrl = async () => {
    const value = url.trim();
    if (!/^https?:\/\//.test(value)) return notify("Escribe una URL que empiece por http(s)://");
    setBusy(true);
    const ok = await checkImageUrl(value);
    setBusy(false);
    if (!ok) return notify("No se pudo cargar la imagen de esa URL");
    setCustomWallpaper({ type: "image", value });
    setUrl("");
    notify("Fondo de escritorio actualizado");
  };

  const btn = "inline-flex h-8 items-center gap-2 rounded-lg bg-fg/[0.07] px-3 text-[13px] font-medium transition hover:bg-fg/[0.12] active:scale-95 disabled:opacity-50";

  return (
    <div className="flex flex-col gap-3 border-t border-fg/[0.06] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className={btn}>
          <Icon name="download" className="size-4 rotate-180" />
          {busy ? "Procesando…" : "Subir imagen"}
        </button>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => fromFile(e.target.files?.[0])} />
        <label className={`${btn} cursor-pointer`}>
          <span className="size-4 rounded-full ring-1 ring-fg/20" style={{ background: color }} />
          Color sólido
          <input
            type="color"
            value={color}
            onChange={(e) => setCustomWallpaper({ type: "color", value: e.target.value })}
            className="sr-only"
          />
        </label>
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          fromUrl();
        }}
      >
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="…o pega la URL de una imagen"
          className="h-8 min-w-0 flex-1 rounded-lg border border-fg/[0.1] bg-transparent px-3 text-[13px] outline-none focus:border-accent"
        />
        <button type="submit" disabled={busy || !url.trim()} className={btn}>
          Usar
        </button>
      </form>
    </div>
  );
}

/** Cambiar entre la versión escritorio (ventanas) y la web (dashboard). */
function InterfaceGroup() {
  const current: Version = usePathname().startsWith(VERSIONS.web.href) ? "web" : "escritorio";
  return (
    <Group title="Versión" description="Las dos usan las mismas apps y preferencias. Puedes cambiar cuando quieras.">
      <div className="grid grid-cols-2 gap-3 p-4">
        {(Object.keys(VERSIONS) as Version[]).map((v) => {
          const selected = v === current;
          return (
            <a
              key={v}
              href={versionHref(v, "configuracion")}
              aria-current={selected ? "true" : undefined}
              className={`flex items-center gap-3 rounded-xl p-3 ring-2 transition-all duration-200 ${
                selected ? "bg-accent/[0.06] ring-accent" : "ring-fg/[0.08] hover:ring-fg/20"
              }`}
            >
              <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${selected ? "bg-accent text-white" : "bg-fg/[0.06]"}`}>
                <Icon name={v === "web" ? "sidebar" : "window"} className="size-[18px]" />
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-medium">{VERSIONS[v].label}</span>
                <span className="block truncate text-xs text-ctp-overlay1">{VERSIONS[v].description}</span>
              </span>
            </a>
          );
        })}
      </div>
    </Group>
  );
}

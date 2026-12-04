"use client";

import { useMemo, useSyncExternalStore } from "react";

/**
 * Preferencias del escritorio. La fuente de verdad son los data-attributes de <html>
 * (los fija un script antes del primer paint) + localStorage para persistir.
 */
export type Theme = "light" | "dark";
export type PrefKey = "theme" | "accent" | "wallpaper";

export const ACCENTS = [
  { id: "indigo", label: "Índigo", color: "#6366f1" },
  { id: "blue", label: "Azul", color: "#3b82f6" },
  { id: "teal", label: "Turquesa", color: "#14b8a6" },
  { id: "green", label: "Verde", color: "#22a55b" },
  { id: "yellow", label: "Ámbar", color: "#d99a06" },
  { id: "orange", label: "Coral", color: "#f26b3a" },
  { id: "red", label: "Rojo", color: "#e5484d" },
  { id: "pink", label: "Rosa", color: "#e5539b" },
  { id: "purple", label: "Violeta", color: "#8b5cf6" },
  { id: "graphite", label: "Grafito", color: "#71717a" },
] as const;

export const WALLPAPERS = [
  { id: "bruma", label: "Bruma" },
  { id: "aurora", label: "Aurora" },
  { id: "montanas", label: "Montañas" },
  { id: "ondas", label: "Ondas" },
  { id: "dunas", label: "Dunas" },
  { id: "cosmos", label: "Cosmos" },
  { id: "geometrico", label: "Geométrico" },
  { id: "noche", label: "Noche" },
  { id: "bosque", label: "Bosque" },
  { id: "amanecer", label: "Amanecer" },
  { id: "grafito", label: "Grafito" },
] as const;

export const DEFAULTS: Record<PrefKey, string> = { theme: "light", accent: "indigo", wallpaper: "bruma" };

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export function setPref(key: PrefKey, value: string) {
  const html = document.documentElement;
  if (key === "theme") {
    html.classList.add("theme-switching");
    window.setTimeout(() => html.classList.remove("theme-switching"), 350);
  }
  html.dataset[key] = value;
  try {
    localStorage.setItem(key, value);
  } catch {}
  listeners.forEach((l) => l());
}

export function usePref(key: PrefKey): string {
  return useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset[key] ?? DEFAULTS[key],
    () => DEFAULTS[key],
  );
}

export function toggleTheme() {
  setPref("theme", document.documentElement.dataset.theme === "dark" ? "light" : "dark");
}

// ── Fondo personalizado (imagen subida, URL o color sólido) ─────────────
const CUSTOM_KEY = "wallpaper-custom";
export type CustomWallpaper = { type: "image"; value: string } | { type: "color"; value: string };

function readCustom(): string | null {
  try {
    return localStorage.getItem(CUSTOM_KEY);
  } catch {
    return null;
  }
}

export function useCustomWallpaper(): CustomWallpaper | null {
  const raw = useSyncExternalStore(subscribe, readCustom, () => null);
  return useMemo(() => {
    try {
      return raw ? (JSON.parse(raw) as CustomWallpaper) : null;
    } catch {
      return null;
    }
  }, [raw]);
}

/** Guarda y activa un fondo personalizado. Devuelve false si no cabe en localStorage. */
export function setCustomWallpaper(cw: CustomWallpaper): boolean {
  try {
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(cw));
  } catch {
    return false;
  }
  setPref("wallpaper", "custom");
  return true;
}

/** Reduce la imagen (máx. 2560 px de ancho, JPEG) para que quepa en localStorage. */
export async function imageFileToDataUrl(file: File, maxW = 2560): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxW / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

export async function setWallpaperFromFile(file: File): Promise<boolean> {
  if (!file.type.startsWith("image/")) return false;
  return setCustomWallpaper({ type: "image", value: await imageFileToDataUrl(file) });
}

/** Verifica que la URL sea una imagen cargable antes de usarla. */
export function checkImageUrl(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = url;
  });
}

/** Clase y estilo del fondo activo. */
export function wallpaperProps(id: string, custom: CustomWallpaper | null): { className: string; style?: React.CSSProperties } {
  if (id === "custom" && custom) {
    return custom.type === "color"
      ? { className: "", style: { backgroundColor: custom.value } }
      : { className: "bg-cover bg-center", style: { backgroundImage: `url("${custom.value.replace(/"/g, "%22")}")`, backgroundColor: "#111" } };
  }
  return { className: `wp-${WALLPAPERS.some((w) => w.id === id) ? id : DEFAULTS.wallpaper}` };
}

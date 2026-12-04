/** Las dos versiones de la interfaz. Comparten apps, preferencias y datos del navegador. */
export const VERSIONS = {
  escritorio: { href: "/", label: "Escritorio", description: "Ventanas, isla y lanzador" },
  web: { href: "/web", label: "Web", description: "Dashboard con barra lateral" },
} as const;

export type Version = keyof typeof VERSIONS;

/** URL de la otra versión, abriendo la app indicada (si hay). */
export function versionHref(version: Version, appId?: string | null) {
  return `${VERSIONS[version].href}${appId ? `#${appId}` : ""}`;
}

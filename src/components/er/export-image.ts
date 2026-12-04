import { bounds, type Schema } from "@/lib/er/model";
import { tableSize } from "./geometry";
import { download } from "./ui";

const PROPS = ["fill", "stroke", "stroke-width", "stroke-dasharray", "stroke-linecap", "opacity", "font-family", "font-size", "font-weight", "font-style", "color", "filter"];

/**
 * Exporta el diagrama completo (no solo lo visible) como SVG o PNG.
 * Copia el SVG en vivo, le pega los estilos calculados (los colores del
 * tema actual) y quita los elementos de interfaz (asas, cuadrícula).
 */
export async function exportImage(svg: SVGSVGElement, schema: Schema, format: "png" | "svg", name: string) {
  const bb = bounds(schema, tableSize);
  if (!bb) return;
  const pad = 48;
  const W = Math.ceil(bb.w + pad * 2 + 60);
  const H = Math.ceil(bb.h + pad * 2);

  const clone = svg.cloneNode(true) as SVGSVGElement;
  const src = [svg, ...svg.querySelectorAll("*")];
  const dst = [clone, ...clone.querySelectorAll("*")];
  src.forEach((el, i) => {
    const cs = getComputedStyle(el);
    const d = dst[i] as SVGElement;
    for (const p of PROPS) {
      let v = cs.getPropertyValue(p);
      if (!v) continue;
      if (p === "font-family") v += /mono/i.test(v) ? ", ui-monospace, Menlo, monospace" : ", system-ui, -apple-system, Segoe UI, sans-serif";
      d.style.setProperty(p, v);
    }
    d.removeAttribute("class");
  });
  clone.querySelectorAll('[data-export="skip"]').forEach((n) => n.remove());
  // Restablece la opacidad de tablas/relaciones atenuadas por hover o búsqueda
  clone.querySelectorAll<SVGElement>("[data-table], [data-rel]").forEach((n) => n.style.setProperty("opacity", "1"));
  clone.querySelector("[data-viewport]")?.setAttribute("transform", `translate(${pad - bb.x} ${pad - bb.y})`);
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(W));
  clone.setAttribute("height", String(H));
  clone.setAttribute("viewBox", `0 0 ${W} ${H}`);
  clone.removeAttribute("style");

  const bg = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  bg.setAttribute("width", "100%");
  bg.setAttribute("height", "100%");
  bg.setAttribute("fill", getComputedStyle(svg.parentElement ?? svg).backgroundColor || "#ffffff");
  clone.insertBefore(bg, clone.firstChild);

  const xml = new XMLSerializer().serializeToString(clone);
  const blob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
  if (format === "svg") return download(blob, `${name}.svg`);

  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(2, 16000 / Math.max(W, H));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, W, H);
    const png = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
    if (png) download(png, `${name}.png`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

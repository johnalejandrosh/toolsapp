/**
 * Tableros embebidos en la app "Tableros".
 * Los de esta lista vienen fijos con la app; además, desde la propia app puedes agregar
 * los tuyos (se guardan en este navegador).
 *
 * Usa la URL de "insertar" / "publicar en la web" del servicio: muchos sitios bloquean
 * que se les muestre dentro de un iframe si usas la URL normal.
 */
export type Tablero = {
  id: string;
  name: string;
  url: string;
  description?: string;
};

export const TABLEROS: Tablero[] = [];

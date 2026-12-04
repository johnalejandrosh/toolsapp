import { useCallback, useState } from "react";

const LIMIT = 120;

type H<T> = { past: T[]; present: T; future: T[]; base: T | null };

/**
 * Estado con deshacer/rehacer.
 * - `set(fn)`: cambio normal, queda en el historial.
 * - `begin()` + `set(fn, true)` + `end()`: cambios continuos (arrastrar, escribir)
 *   que cuentan como un solo paso.
 */
export function useHistory<T>(initial: () => T) {
  const [h, setH] = useState<H<T>>(() => ({ past: [], present: initial(), future: [], base: null }));

  const set = useCallback((fn: (s: T) => T, transient = false) => {
    setH((h) => {
      const next = fn(h.present);
      if (next === h.present) return h;
      if (transient || h.base !== null) return { ...h, present: next };
      return { past: [...h.past, h.present].slice(-LIMIT), present: next, future: [], base: null };
    });
  }, []);

  const begin = useCallback(() => setH((h) => (h.base === null ? { ...h, base: h.present } : h)), []);

  const end = useCallback(() => {
    setH((h) => {
      if (h.base === null) return h;
      if (h.base === h.present) return { ...h, base: null };
      return { past: [...h.past, h.base].slice(-LIMIT), present: h.present, future: [], base: null };
    });
  }, []);

  const undo = useCallback(() => {
    setH((h) => {
      if (h.base !== null || !h.past.length) return h;
      return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future], base: null };
    });
  }, []);

  const redo = useCallback(() => {
    setH((h) => {
      if (h.base !== null || !h.future.length) return h;
      return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1), base: null };
    });
  }, []);

  return { state: h.present, set, begin, end, undo, redo, canUndo: h.past.length > 0, canRedo: h.future.length > 0 };
}

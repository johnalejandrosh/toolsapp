"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(max-width: 767px)";

/** Pantalla estrecha (móvil). */
export function useMobile() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(QUERY);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}

"use client";

import dynamic from "next/dynamic";
import { BootScreen } from "./boot-screen";
import type { OsData } from "./types";

// El escritorio depende del tamaño de pantalla y de localStorage: solo cliente.
const Desktop = dynamic(() => import("./desktop"), { ssr: false, loading: () => <BootScreen /> });

export function DesktopLoader({ data }: { data: OsData }) {
  return <Desktop data={data} />;
}

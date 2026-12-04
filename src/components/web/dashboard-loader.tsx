"use client";

import dynamic from "next/dynamic";
import { BootScreen } from "@/components/os/boot-screen";
import type { OsData } from "@/components/os/types";

// Igual que el escritorio: depende de localStorage y del hash de la URL, solo cliente.
const Dashboard = dynamic(() => import("./dashboard"), { ssr: false, loading: () => <BootScreen /> });

export function DashboardLoader({ data }: { data: OsData }) {
  return <Dashboard data={data} />;
}

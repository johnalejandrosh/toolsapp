import type { Metadata } from "next";
import { DashboardLoader } from "@/components/web/dashboard-loader";
import { getOsData } from "@/lib/os-data";

export const metadata: Metadata = {
  title: "toolbox web",
  description: "Versión web (dashboard) de toolbox: las mismas herramientas en una barra lateral, sin ventanas.",
};

/** Versión web: dashboard con barra lateral. La versión escritorio vive en /. */
export default function WebPage() {
  return <DashboardLoader data={getOsData()} />;
}

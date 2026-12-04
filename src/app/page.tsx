import { DesktopLoader } from "@/components/os/desktop-loader";
import { getOsData } from "@/lib/os-data";

/** Versión escritorio: ventanas, isla y lanzador. La versión web vive en /web. */
export default function Home() {
  return <DesktopLoader data={getOsData()} />;
}

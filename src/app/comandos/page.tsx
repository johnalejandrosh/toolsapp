import { redirect } from "next/navigation";

// Las secciones ahora son aplicaciones del escritorio.
export default function ComandosPage() {
  redirect("/#atajos");
}

import { redirect } from "next/navigation";

// Las plantillas ahora están dentro de Rutinas.
export default function PlantillasOnline() {
  redirect("/admin/rutinas");
}

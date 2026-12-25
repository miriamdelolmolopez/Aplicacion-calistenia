import { redirect } from "next/navigation";
import { quien, yo } from "@/lib/yo";

export default async function Inicio() {
  const antes = await quien();
  // Primero el alta (pantalla a pantalla) y después los textos legales.
  if (antes && !antes.completo && !antes.esAdmin && !antes.equipo) redirect("/datos");
  const q = await yo();
  if (q.esAdmin) redirect("/admin/reservas");
  if (q.equipo) redirect("/admin/mas");
  if (!q.completo) redirect("/datos");
  redirect(q.reservas ? "/clases" : q.online ? "/rutina" : "/servicios");
}

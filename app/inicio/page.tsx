import { redirect } from "next/navigation";
import { yo } from "@/lib/yo";

export default async function Inicio() {
  const q = await yo();
  if (q.esAdmin) redirect("/admin/reservas");
  if (q.equipo) redirect("/admin/mas");
  if (!q.completo) redirect("/datos");
  redirect(q.reservas ? "/clases" : q.online ? "/rutina" : "/servicios");
}

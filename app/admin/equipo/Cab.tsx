import { quien } from "@/lib/yo";
import { Pestanas } from "../../ui";

export default async function CabEquipo({ actual }: { actual: "miembros" | "roles" | "ubicaciones" | "historial" }) {
  const items: [string, string, string][] = [["miembros", "Miembros", "/admin/equipo"], ["roles", "Roles y permisos", "/admin/equipo/roles"], ["ubicaciones", "Ubicaciones", "/admin/equipo/ubicaciones"]];
  if ((await quien())?.esAdmin) items.push(["historial", "Historial", "/admin/equipo/historial"]);
  return (
    <>
      <h1>Equipo</h1>
      <Pestanas actual={actual} items={items} />
    </>
  );
}

import { requireAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import styles from "../../admin.module.css";
import Centros, { type Centro } from "../Centros";
import { colorAutomatico } from "../colorAutomatico";

export const metadata = { title: "Ubicaciones · Administración" };

// Centros (archivo 141): sin él, la lista sale vacía.
export default async function PaginaCentros() {
  const { user } = await requireAdmin("equipo");
  const admin = createAdminClient();
  const [{ data: centros }, { data: miembros }, { data: tipos }, { data: enlaces }, { data: clientes }, { data: roles }] = await Promise.all([
    admin.from("centros").select("*").eq("creado_por", user.id).order("nombre"),
    admin.from("equipo_miembros").select("id, nombre, rol_id").eq("creado_por", user.id).order("nombre"),
    admin.from("tipos_clase").select("id, nombre").order("nombre"),
    admin.from("centro_miembros").select("centro_id, miembro_id"),
    admin.from("cliente_centros").select("todos, centros"),
    admin.from("equipo_roles").select("*").eq("creado_por", user.id),
  ]);
  const completos: Centro[] = (centros ?? []).map((c) => ({
    ...(c as Omit<Centro, "miembros" | "clientes">),
    clientes: (clientes ?? []).filter((x) => x.todos || (x.centros as string[]).includes(c.id)).length,
    miembros: (enlaces ?? []).filter((x) => x.centro_id === c.id).map((x) => x.miembro_id as string),
  }));
  return (
    <main className={styles.pagina}>
      <h1>Ubicaciones</h1>
      <Centros centros={completos} equipo={(miembros ?? []).map((m) => {
        const rol = (roles ?? []).find((r) => r.id === m.rol_id);
        return { id: m.id as string, nombre: m.nombre as string, detalle: (rol?.nombre as string | undefined) ?? "Sin rol", color: colorAutomatico(rol) };
      })} tiposClase={tipos ?? []} />
    </main>
  );
}

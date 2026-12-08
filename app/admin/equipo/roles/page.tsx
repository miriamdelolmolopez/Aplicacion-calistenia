import { requireAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import styles from "../../admin.module.css";
import { ListaRoles } from "../Equipo";
import { esFijo, type Rol } from "../permisos";
import { asegurarAdministrador } from "../rolAdministrador";

export const metadata = { title: "Roles y permisos · Administración" };

export default async function RolesEquipo() {
  const { user } = await requireAdmin("equipo");
  await asegurarAdministrador(user.id);
  const admin = createAdminClient();
  const [{ data }, { data: miembros }] = await Promise.all([admin.from("equipo_roles").select("*").eq("creado_por", user.id).order("nombre"), admin.from("equipo_miembros").select("id, nombre, rol_id").eq("creado_por", user.id)]);
  const usos: Record<string, { id: string; nombre: string }[]> = {};
  for (const m of miembros ?? []) if (m.rol_id) (usos[m.rol_id as string] ??= []).push({ id: m.id as string, nombre: m.nombre as string });
  return (
    <main className={styles.pagina}>
      <h1>Roles y permisos</h1>
      <ListaRoles roles={((data ?? []) as Rol[]).map((r) => ({ ...r, fijo: esFijo(r.permisos) }))} usos={usos} />
    </main>
  );
}

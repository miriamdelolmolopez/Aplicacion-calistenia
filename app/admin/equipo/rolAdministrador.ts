import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { esFijo, SECCIONES } from "./permisos";

const todo = { ...Object.fromEntries(SECCIONES.map((s) => [s, "editar"])), _clientes: "todos" };
const SUPER = { nombre: "Superadmin", descripcion: "Acceso total a todo: ubicaciones, clientes y equipo." };

// Siempre existe el rol Superadmin (no se puede cambiar) y lo tiene una sola persona: la dueña de la cuenta.
// Los demás roles los crea ella cuando los necesite.
export async function asegurarEquipo(duenaId: string) {
  const db = createAdminClient();
  const { data: roles, error } = await db.from("equipo_roles").select("id, nombre, permisos").eq("creado_por", duenaId);
  if (error) return;
  const fijo = roles.find((r) => esFijo(r.permisos));
  let superId = fijo?.id as string | undefined;
  if (fijo?.nombre !== SUPER.nombre) {
    const v = { ...SUPER, permisos: { ...todo, _fijo: true } };
    if (superId) await db.from("equipo_roles").update(v).eq("id", superId);
    else superId = (await db.from("equipo_roles").insert({ ...v, creado_por: duenaId }).select("id").single()).data?.id;
  }
  const { data: yo } = await db.from("profiles").select("nombre, email").eq("id", duenaId).single();
  if (!superId || !yo?.email) return;
  const email = String(yo.email).toLowerCase();
  const { data: mio } = await db.from("equipo_miembros").select("id, rol_ids").eq("creado_por", duenaId).eq("email", email).maybeSingle();
  if (!mio) await db.from("equipo_miembros").insert({ creado_por: duenaId, nombre: (yo.nombre as string) || "Superadmin", email, rol_ids: [superId], todos_clientes: true });
  else if (!(mio.rol_ids as string[]).includes(superId)) await db.from("equipo_miembros").update({ rol_ids: [superId], activo: true, todos_clientes: true }).eq("id", mio.id);
}

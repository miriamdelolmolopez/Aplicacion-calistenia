import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { esFijo, SECCIONES } from "./permisos";

// Cada cuenta tiene siempre un rol «Administrador» con todo en edición completa. Si falta, se crea.
export async function asegurarAdministrador(duenaId: string) {
  const admin = createAdminClient();
  const { data, error } = await admin.from("equipo_roles").select("permisos").eq("creado_por", duenaId);
  if (error || data.some((r) => esFijo(r.permisos))) return;
  const permisos = { ...Object.fromEntries(SECCIONES.map((s) => [s, "editar"])), _clientes: "todos", _fijo: true };
  await admin.from("equipo_roles").insert({ creado_por: duenaId, nombre: "Administrador", permisos });
}

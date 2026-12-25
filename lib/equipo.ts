import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { combinar, limpiarPermisos, type Permisos } from "@/app/admin/equipo/permisos";

// Lo que puede hacer una cuenta de equipo. Sin ficha activa en Equipo no puede hacer nada.
export type Equipo = { duenaId: string; miembroId: string; permisos: Permisos; soloSusClientes: boolean; clientes: Set<string> };

export async function equipoDe(email: string): Promise<Equipo | null> {
  const db = createAdminClient();
  const { data: m } = await db.from("equipo_miembros").select("id, creado_por, rol_ids, accesos, activo, solo_asignados, todos_clientes, clientes").eq("email", email.toLowerCase()).eq("activo", true).limit(1).maybeSingle();
  if (!m) return null;
  const { data: duena } = await db.from("profiles").select("rol").eq("id", m.creado_por).maybeSingle();
  if (duena?.rol !== "admin") return null;
  const { data: roles } = await db.from("equipo_roles").select("permisos").eq("creado_por", m.creado_por).in("id", m.rol_ids as string[]);
  const base = combinar((roles ?? []).map((r) => r.permisos));
  const soloSusClientes = !!m.solo_asignados || base._clientes === "asignados";
  const clientes = new Set((m.clientes ?? []) as string[]);
  if (soloSusClientes && m.todos_clientes) {
    // «Todos los clientes de estas ubicaciones».
    const { data: suyas } = await db.from("centro_miembros").select("centro_id").eq("miembro_id", m.id);
    const ids = (suyas ?? []).map((x) => x.centro_id as string);
    if (ids.length) {
      const { data: cc } = await db.from("cliente_centros").select("user_id, todos, centros");
      for (const c of cc ?? []) if (c.todos || ((c.centros ?? []) as string[]).some((x) => ids.includes(x))) clientes.add(c.user_id as string);
    }
  }
  return { duenaId: m.creado_por as string, miembroId: m.id as string, permisos: m.accesos ? limpiarPermisos(m.accesos) : base, soloSusClientes, clientes };
}

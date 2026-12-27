import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { fotosDe } from "@/lib/fotos";
import type { Apuntado } from "@/app/clases/Apuntados";

// Quién tiene reserva en cada clase, sin quienes han pedido no mostrarse.
// Si todavía no existe la casilla (falta el paso 172) no se enseña a nadie: no podrían haberlo pedido.
export async function apuntadosDe(sesiones: string[]): Promise<Map<string, Apuntado[]>> {
  const salida = new Map<string, Apuntado[]>();
  if (!sesiones.length) return salida;
  const { data, error } = await createAdminClient().from("reservas").select("sesion_id, user_id, profiles!reservas_user_id_fkey(nombre, apellidos, ocultar_en_clases)").in("sesion_id", sesiones).eq("estado", "reservada").order("creado_en");
  if (error) return salida;
  type F = { sesion_id: string; user_id: string; profiles: { nombre: string | null; apellidos: string | null; ocultar_en_clases: boolean | null } | null };
  const visibles = ((data ?? []) as unknown as F[]).filter((r) => r.profiles && !r.profiles.ocultar_en_clases);
  const fotos = await fotosDe(visibles.map((r) => r.user_id));
  for (const r of visibles) {
    const nombre = [r.profiles!.nombre, r.profiles!.apellidos].filter(Boolean).join(" ") || "Sin nombre";
    salida.set(r.sesion_id, [...(salida.get(r.sesion_id) ?? []), { id: r.user_id, nombre, foto: fotos.get(r.user_id) ?? null }]);
  }
  return salida;
}

import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { hoy, mas } from "@/lib/dia";

// Qué recibe quien entra con el enlace de prueba gratis: créditos, tiempo y servicios (en los ajustes).
export const SERVICIOS_PRUEBA: [string, string][] = [["grupal", "Clases grupales"], ["individual", "Clases 1 a 1"], ["online", "Entrenamiento online"]];
export type ConfigPrueba = { creditos: number | null; dias: number | null; servicios: string[] };

export async function configPrueba(): Promise<ConfigPrueba> {
  const { data } = await createAdminClient().from("ajustes").select("clave, valor").in("clave", ["prueba_creditos", "prueba_dias", "prueba_servicios"]);
  const v = (k: string) => (data?.find((a) => a.clave === k)?.valor as string | undefined) ?? "";
  return { creditos: Number(v("prueba_creditos")) || null, dias: Number(v("prueba_dias")) || null, servicios: v("prueba_servicios").split(",").filter((x) => SERVICIOS_PRUEBA.some(([k]) => k === x)) };
}

// Se da una sola vez, al completar sus datos quien llegó por el enlace de prueba. Sin configurar, todo sigue como antes.
export async function darPrueba(userId: string) {
  const db = createAdminClient();
  const c = await configPrueba();
  if (!c.servicios.length || (!c.creditos && !c.dias)) return;
  const [{ data: cuenta }, { data: perfil }, { count }, { data: gastada }] = await Promise.all([
    db.auth.admin.getUserById(userId),
    db.from("profiles").select("rol").eq("id", userId).maybeSingle(),
    db.from("bonos").select("id", { count: "exact", head: true }).eq("user_id", userId),
    db.rpc("prueba_gastada", { p_user: userId }),
  ]);
  if (cuenta.user?.user_metadata?.origen !== "prueba" || perfil?.rol !== "invitado" || count || gastada) return;
  for (const servicio of c.servicios) {
    // Sin créditos puestos, las clases que quiera dentro del tiempo.
    const { error } = await db.rpc("dar_regalo", { p_user: userId, p_servicio: servicio, p_desde: hoy(), p_hasta: mas(hoy(), c.dias ?? 30), p_clases: servicio === "online" ? 1 : (c.creditos ?? 100), p_admin: null });
    if (error) console.error("prueba gratis:", error.message);
  }
}

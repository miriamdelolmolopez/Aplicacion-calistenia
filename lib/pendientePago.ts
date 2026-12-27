import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// ¿Tiene una tarifa online esperando a que se confirme el pago (y ninguna otra en marcha)?
export async function onlinePendienteDePago(persona: string): Promise<boolean> {
  const db = createAdminClient();
  const { data: bonos } = await db.from("bonos").select("id, estado").eq("user_id", persona).eq("servicio", "online").in("estado", ["activo", "en_cola"]);
  if (!bonos?.length || bonos.some((b) => b.estado === "activo")) return false;
  const { data: pagos } = await db.from("pagos").select("id").in("bono_id", bonos.map((b) => b.id)).eq("estado", "pendiente").limit(1);
  return !!pagos?.length;
}

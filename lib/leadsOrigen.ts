import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// El origen de un lead que entra solo (formularios) queda en la lista de orígenes, para verlo y elegirlo a mano.
export async function guardarOrigen(entrenadorId: string, nombre: string): Promise<string> {
  const origen = nombre.trim().slice(0, 40) || "Formulario";
  await createAdminClient().from("leads_origenes").upsert({ entrenador_id: entrenadorId, nombre: origen, orden: 99 }, { onConflict: "entrenador_id,nombre", ignoreDuplicates: true });
  return origen;
}

import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { duenoDeLeads } from "@/app/admin/leads/datos";

// Los leads que siguen en el primer estado («Nuevo lead»): los que aún no se han atendido.
export async function leadsNuevos(): Promise<{ id: string; nombre: string; apellidos: string; llegada_en: string }[]> {
  const db = createAdminClient();
  const dueno = await duenoDeLeads();
  const { data: primero } = await db.from("leads_estados").select("id").eq("entrenador_id", dueno).order("orden").limit(1).maybeSingle();
  if (!primero) return [];
  const { data } = await db.from("leads").select("id, nombre, apellidos, llegada_en").eq("entrenador_id", dueno).eq("estado_id", primero.id).order("llegada_en", { ascending: false }).limit(200);
  return data ?? [];
}

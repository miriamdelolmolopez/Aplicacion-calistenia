import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { DatosLeads, EstadoL, LeadL } from "@/lib/informesLeads";

// Lee los leads de un entrenador para el informe de Conversión. Solo lee: no crea estados ni cambia nada.
export async function leerDatosLeads(entrenadorId: string): Promise<DatosLeads> {
  const admin = createAdminClient();
  const [{ data: estados }, { data: tipos }, { data: etiquetas }] = await Promise.all([
    admin.from("leads_estados").select("id, nombre, orden, es_ganado").eq("entrenador_id", entrenadorId).order("orden"),
    admin.from("leads_tipos").select("id, nombre").eq("entrenador_id", entrenadorId),
    admin.from("leads_etiquetas").select("id, nombre").eq("entrenador_id", entrenadorId),
  ]);

  const leads: LeadL[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await admin
      .from("leads")
      .select("id, nombre, apellidos, estado_id, tipo, tipo_id, destino, manual, etiqueta_ids, cliente_id, llegada_en, actualizado_en")
      .eq("entrenador_id", entrenadorId)
      .range(desde, desde + 999);
    if (error) throw new Error(error.message);
    const lote = (data ?? []) as unknown as LeadL[];
    leads.push(...lote.map((l) => ({ ...l, etiqueta_ids: l.etiqueta_ids ?? [] })));
    if (lote.length < 1000) break;
  }

  // Cuándo se creó la cuenta de cada cliente (para el tiempo que tardó en serlo).
  const ids = [...new Set(leads.map((l) => l.cliente_id).filter((x): x is string => !!x))];
  const clientesCreados: Record<string, string> = {};
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await admin.from("profiles").select("id, creado_en").in("id", ids.slice(i, i + 200));
    for (const p of data ?? []) clientesCreados[p.id as string] = p.creado_en as string;
  }

  return { estados: (estados ?? []) as EstadoL[], leads, tipos: (tipos ?? []) as { id: string; nombre: string }[], etiquetas: (etiquetas ?? []) as { id: string; nombre: string }[], clientesCreados };
}

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Uso = { id: string; enlace_id: string; user_id: string | null; email: string; nombre: string | null; creado_en: string; pago: boolean };

// Los usos, con si la persona ha pagado algo después de usar el enlace (eso es una conversión).
export async function usos(db: SupabaseClient, enlace?: string): Promise<Uso[]> {
  let q = db.from("usos_prueba").select("id, enlace_id, user_id, email, nombre, creado_en").order("creado_en", { ascending: false });
  if (enlace) q = q.eq("enlace_id", enlace);
  const { data } = await q;
  const ids = (data ?? []).map((u) => u.user_id).filter(Boolean) as string[];
  const { data: pagos } = ids.length ? await db.from("pagos").select("user_id, pagado_en").eq("estado", "pagado").gt("importe_centimos", 0).in("user_id", ids) : { data: [] };
  return (data ?? []).map((u) => ({ ...u, pago: (pagos ?? []).some((p) => p.user_id === u.user_id && p.pagado_en >= u.creado_en) }));
}

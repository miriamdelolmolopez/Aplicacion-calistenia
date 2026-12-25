import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// Clases reservadas que todavía no han llegado: ya están descontadas del bono pero aún no se han hecho.
// Se cuentan por bono ("bono") y por bolsa de créditos ("bono|disciplina" o "bono|libre").
export async function porVenir(bonos: string[]): Promise<Map<string, number>> {
  const n = new Map<string, number>();
  if (!bonos.length) return n;
  const { data } = await createAdminClient().from("reservas").select("bono_id, creditos, credito_de, sesiones_clase!inner(empieza_en)").in("bono_id", bonos).eq("estado", "reservada").gt("sesiones_clase.empieza_en", new Date().toISOString());
  for (const r of (data ?? []) as unknown as { bono_id: string; creditos: number | null; credito_de: string | null }[]) {
    for (const k of [r.bono_id, `${r.bono_id}|${r.credito_de ?? "libre"}`]) n.set(k, (n.get(k) ?? 0) + (r.creditos ?? 1));
  }
  return n;
}

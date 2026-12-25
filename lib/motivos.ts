import type { SupabaseClient } from "@supabase/supabase-js";

export const MOTIVOS = ["Mínimo de personas no alcanzado", "Lluvia (sin sitio cubierto)", "Profesor/a de baja", "Por festivo", "Por vacaciones del profesor/a", "Otro"];

// Los motivos que se han escrito a mano y guardado para otras veces.
export async function motivosPropios(db: SupabaseClient): Promise<string[]> {
  const { data } = await db.from("ajustes").select("valor").eq("clave", "motivos_cancelacion").maybeSingle();
  try {
    const x = JSON.parse((data?.valor as string) ?? "[]");
    return Array.isArray(x) ? x.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}

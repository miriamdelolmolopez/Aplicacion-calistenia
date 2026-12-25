import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { TITULAR } from "@/lib/legal";

export const CLAVES_NEGOCIO = ["nombre", "nif", "direccion", "email", "telefono"] as const;

// Datos del negocio que salen en las facturas: los que has guardado en tu perfil; si falta alguno, los de siempre.
export async function titular(): Promise<typeof TITULAR> {
  const { data } = await createAdminClient().from("ajustes").select("clave, valor").in("clave", CLAVES_NEGOCIO.map((c) => "negocio_" + c));
  const mapa = new Map((data ?? []).map((x) => [x.clave as string, String(x.valor ?? "").trim()]));
  const v = (c: (typeof CLAVES_NEGOCIO)[number]) => mapa.get("negocio_" + c) || TITULAR[c];
  return { nombre: v("nombre"), nif: v("nif"), direccion: v("direccion"), email: v("email"), telefono: v("telefono") };
}

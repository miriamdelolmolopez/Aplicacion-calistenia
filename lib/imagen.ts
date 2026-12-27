import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// Uso de la imagen: voluntario y revocable. Si cambia la frase, hay que cambiar también la versión.
export const IMAGEN_VERSION = "2026-12";
export const IMAGEN_FRASE = "Acepto que Miriam del Olmo use mi imagen (fotos y vídeos) en redes sociales, web y publicidad.";
export const IMAGEN_PHRASE = "I agree that Miriam del Olmo may use my image (photos and videos) on social media, website and advertising.";

// Lo último que ha dicho esta persona: sí, no, o null si todavía no se le ha preguntado.
export async function usoImagen(persona: string): Promise<boolean | null> {
  const { data, error } = await createAdminClient().from("consentimientos").select("concedido").eq("user_id", persona).eq("tipo", "imagen").order("aceptado_en", { ascending: false }).limit(1);
  // Si la consulta falla no se bloquea a nadie por una casilla voluntaria.
  if (error) return false;
  return data?.length ? !!data[0].concedido : null;
}

// Guarda la respuesta (una fila nueva cada vez, así queda el historial) y, si es que sí, la frase exacta.
export async function guardarImagen(persona: string, si: boolean) {
  const db = createAdminClient();
  const { error } = await db.from("consentimientos").insert({ user_id: persona, tipo: "imagen", version: IMAGEN_VERSION, concedido: si });
  if (error) return false;
  if (si) {
    const { data: p } = await db.from("profiles").select("nombre, apellidos, email").eq("id", persona).single();
    const firmante = [[p?.nombre, p?.apellidos].filter(Boolean).join(" "), p?.email].filter(Boolean).join(" · ");
    await db.from("firmas_legales").upsert({ user_id: persona, documento: "imagen", nombre: "Uso de imagen", version: IMAGEN_VERSION, contenido: IMAGEN_FRASE, firmante }, { onConflict: "user_id,documento,version", ignoreDuplicates: true });
  }
  return true;
}

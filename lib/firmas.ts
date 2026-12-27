import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type Pendiente = { clave: string; nombre: string; version: string; contenido: string };

// Textos que a esta persona le faltan por aceptar: activos, que lo piden, publicados y sin aceptar en su versión actual.
export async function porFirmar(persona: string): Promise<Pendiente[]> {
  const db = createAdminClient();
  const [{ data: docs }, { data: textos }, { data: firmas }, { data: antes }] = await Promise.all([
    db.from("documentos_legales").select("clave, nombre").eq("activo", true).eq("firmar", true).order("orden"),
    db.from("textos_legales").select("documento, version, contenido").eq("vigente", true),
    db.from("firmas_legales").select("documento, version").eq("user_id", persona),
    // Lo que ya aceptaron en la versión anterior de CalisCoach también cuenta.
    db.from("consentimientos").select("tipo, version").eq("user_id", persona).eq("concedido", true),
  ]);
  const firmadas = new Set([...(firmas ?? []).map((f) => `${f.documento}|${f.version}`), ...(antes ?? []).map((c) => `${c.tipo}|${c.version}`)]);
  return (docs ?? []).flatMap((d) => {
    const t = (textos ?? []).find((x) => x.documento === d.clave);
    if (!t || firmadas.has(`${d.clave}|${t.version}`)) return [];
    return [{ clave: d.clave as string, nombre: d.nombre as string, version: t.version as string, contenido: t.contenido as string }];
  });
}

// Lo que ya ha firmado, lo último primero.
export async function firmadosPor(persona: string) {
  const { data } = await createAdminClient().from("firmas_legales").select("id, nombre, version, firmado_en").eq("user_id", persona).order("firmado_en", { ascending: false });
  return (data ?? []) as { id: string; nombre: string; version: string; firmado_en: string }[];
}

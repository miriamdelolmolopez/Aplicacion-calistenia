import { analizarTexto } from "@/lib/legalTexto";
import { createAdminClient } from "@/lib/supabase/admin";
import PaginaLegal from "./PaginaLegal";

export const dynamic = "force-dynamic";

// Muestra la versión vigente de un texto legal, tal y como está guardada en la base de datos.
export default async function DocumentoLegal({ documento, titulo }: { documento: string; titulo: string }) {
  const db = createAdminClient();
  const { data: docs } = await db.from("documentos_legales").select("clave, nombre").eq("activo", true).order("orden");
  const enlaces = (docs ?? []).map((d) => ({ href: `/legal/${d.clave}`, texto: d.nombre as string }));
  const { data } = await db
    .from("textos_legales")
    .select("version, contenido, publicado_en")
    .eq("documento", documento)
    .eq("vigente", true)
    .maybeSingle();

  if (!data) {
    return <PaginaLegal enlaces={enlaces} titulo={titulo} secciones={[{ titulo: "Texto no disponible", bloques: [{ p: "Este texto todavía no está publicado." }] }]} />;
  }

  const { intro, secciones } = analizarTexto(data.contenido as string);
  const fecha = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", day: "numeric", month: "long", year: "numeric" }).format(
    new Date(data.publicado_en as string),
  );
  return <PaginaLegal enlaces={enlaces} titulo={titulo} version={data.version as string} fecha={fecha} intro={intro} secciones={secciones} />;
}

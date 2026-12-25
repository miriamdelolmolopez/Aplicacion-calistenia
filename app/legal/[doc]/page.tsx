import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import DocumentoLegal from "../DocumentoLegal";

export default async function Pagina({ params }: PageProps<"/legal/[doc]">) {
  const { doc } = await params;
  const { data } = await createAdminClient().from("documentos_legales").select("nombre").eq("clave", doc).eq("activo", true).maybeSingle();
  if (!data) notFound();
  return <DocumentoLegal documento={doc} titulo={data.nombre as string} />;
}

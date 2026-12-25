import { notFound } from "next/navigation";
import { yo, admin, exigirCliente } from "@/lib/yo";
import { createAdminClient } from "@/lib/supabase/admin";
import { analizarTexto } from "@/lib/legalTexto";
import { Atras } from "../../../ui";
import { Bloques } from "../../../legal/PaginaLegal";
import Imprimir from "./Imprimir";

// El documento tal y como se aceptó, con quién y cuándo. Lo ve su dueño/a y quien lleve sus clientes.
export default async function Firmado({ params }: PageProps<"/perfil/textos/[id]">) {
  const q = await yo();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: f } = await createAdminClient().from("firmas_legales").select("user_id, nombre, version, contenido, firmante, firmado_en").eq("id", id).maybeSingle();
  if (!f) notFound();
  const ajeno = f.user_id !== q.id;
  if (ajeno) await exigirCliente(await admin("Clientes"), f.user_id as string);
  const { intro, secciones } = analizarTexto(f.contenido as string);
  const cuando = new Intl.DateTimeFormat(q.en ? "en-GB" : "es-ES", { timeZone: "Europe/Madrid", dateStyle: "long", timeStyle: "short" }).format(new Date(f.firmado_en as string));
  return (
    <>
      <Atras href={ajeno ? `/admin/clientes/${f.user_id}?v=ajustes` : "/perfil/textos"} />
      <h1>{f.nombre}</h1>
      <Bloques bloques={intro} />
      {secciones.map((s) => <section key={s.titulo}><h2>{s.titulo}</h2><Bloques bloques={s.bloques} /></section>)}
      <div className="tarj firmado">
        <b>{q.t("Aceptado digitalmente", "Digitally accepted")}</b>
        <p>{f.firmante}<br /><small className="gris">{cuando} · {q.t("versión", "version")} {f.version}</small></p>
      </div>
      <Imprimir texto={q.t("Imprimir o guardar en PDF", "Print or save as PDF")} />
    </>
  );
}

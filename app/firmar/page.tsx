import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { quien } from "@/lib/yo";
import { createAdminClient } from "@/lib/supabase/admin";
import { porFirmar } from "@/lib/firmas";
import { analizarTexto } from "@/lib/legalTexto";
import { anotar } from "@/lib/historial";
import { volver } from "@/lib/volver";
import { Boton } from "../Cliente";
import { Bloques } from "../legal/PaginaLegal";
import { cerrarSesion } from "../perfil/salir";

const huella = (docs: { clave: string; version: string }[]) => docs.map((d) => `${d.clave}|${d.version}`).join(",");

async function aceptar(f: FormData) {
  "use server";
  const q = await quien();
  if (!q) redirect("/entrar");
  const docs = await porFirmar(q.id);
  if (!docs.length) redirect("/inicio");
  // Si algún texto ha cambiado mientras lo leía, se le enseña el nuevo antes de aceptar.
  if (f.get("documentos") !== huella(docs)) volver("/firmar", q.t("Los textos han cambiado: revísalos otra vez", "The texts have changed: please check them again"));
  const db = createAdminClient();
  const { data: p } = await db.from("profiles").select("nombre, apellidos, email").eq("id", q.id).single();
  // Queda constancia de quién acepta (nombre y correo de su cuenta), qué texto exacto y cuándo.
  const firmante = [[p?.nombre, p?.apellidos].filter(Boolean).join(" "), p?.email].filter(Boolean).join(" · ");
  const { error } = await db.from("firmas_legales").insert(docs.map((d) => ({ user_id: q.id, documento: d.clave, nombre: d.nombre, version: d.version, contenido: d.contenido, firmante })));
  if (error) volver("/firmar", q.t("No se ha podido guardar", "It could not be saved"));
  const antiguos = docs.filter((d) => d.clave === "privacidad" || d.clave === "terminos");
  if (antiguos.length) await db.from("consentimientos").insert(antiguos.map((d) => ({ user_id: q.id, tipo: d.clave, version: d.version, concedido: true })));
  await anotar("Aceptó los textos legales", { detalle: docs.map((d) => d.nombre).join(", ") });
  // Para que salga ya el aviso de añadir a la pantalla de inicio.
  revalidatePath("/", "layout");
  redirect("/inicio");
}

export default async function Aceptar() {
  const q = await quien();
  if (!q) redirect("/entrar");
  const docs = await porFirmar(q.id);
  if (!docs.length) redirect("/inicio");
  const { count } = await createAdminClient().from("firmas_legales").select("id", { count: "exact", head: true }).eq("user_id", q.id);
  const { t } = q;
  return (
    <>
      <h1>{count ? t("Hemos actualizado los textos legales", "We have updated our legal texts") : t("Antes de empezar", "Before you start")}</h1>
      <p><small>{t("Toca cada texto para leerlo. Para usar CalisCoach tienes que aceptarlos.", "Tap each text to read it. You need to accept them to use CalisCoach.")}</small></p>
      {docs.map((d) => {
        const { intro, secciones } = analizarTexto(d.contenido);
        return (
          <details className="doc-desplegable" key={d.clave}>
            <summary>{d.nombre}</summary>
            <div className="texto-firma">
              <Bloques bloques={intro} />
              {secciones.map((s) => <section key={s.titulo}><h2>{s.titulo}</h2><Bloques bloques={s.bloques} /></section>)}
            </div>
            <p><Link href={`/legal/${d.clave}`} target="_blank" className="atras">{t("Abrir en una página aparte", "Open on its own page")}</Link></p>
          </details>
        );
      })}
      <form action={aceptar}>
        <input type="hidden" name="documentos" value={huella(docs)} />
        <Boton clase="b ancho">{t("Aceptar", "Accept")}</Boton>
      </form>
      <form action={cerrarSesion}><Boton clase="b x ancho">{t("Volver", "Go back")}</Boton></form>
    </>
  );
}

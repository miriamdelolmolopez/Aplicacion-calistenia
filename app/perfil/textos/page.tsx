import { yo } from "@/lib/yo";
import { firmadosPor } from "@/lib/firmas";
import { createAdminClient } from "@/lib/supabase/admin";
import { fecha, clave } from "@/lib/dia";
import { Atras, Fila, Lista } from "../../ui";
import { Boton } from "../../Cliente";
import { volver } from "@/lib/volver";
import { usoImagen, guardarImagen, IMAGEN_FRASE, IMAGEN_PHRASE } from "@/lib/imagen";

async function cambiarImagen(f: FormData) {
  "use server";
  const q = await yo();
  const si = f.has("imagen");
  if ((await usoImagen(q.id)) !== si && !(await guardarImagen(q.id, si))) volver("/perfil/textos", q.t("No se ha podido guardar", "It could not be saved"));
  volver("/perfil/textos", q.t("Guardado", "Saved"));
}

export default async function MisTextos() {
  const q = await yo();
  const { t } = q;
  const [firmas, { data: docs }, imagen] = await Promise.all([
    firmadosPor(q.id),
    createAdminClient().from("documentos_legales").select("clave, nombre").eq("activo", true).order("orden"),
    usoImagen(q.id),
  ]);
  return (
    <>
      <Atras href="/perfil" t={t("Perfil", "Profile")} />
      <h1>{t("Textos legales", "Legal texts")}</h1>
      {!q.esAdmin && (
        <form action={cambiarImagen} className="tarj">
          <label className="casilla"><input type="checkbox" name="imagen" defaultChecked={!!imagen} /><span>{t(IMAGEN_FRASE, IMAGEN_PHRASE)}</span></label>
          <Boton clase="b s">{t("Guardar", "Save")}</Boton>
        </form>
      )}
      <h2>{t("Aceptados por ti", "Accepted by you")}</h2>
      <Lista vacio={t("Todavía no has aceptado ningún texto", "You have not accepted any text yet")}>
        {firmas.map((f) => <Fila key={f.id} t={f.nombre} s={`${t("Aceptado el", "Accepted on")} ${fecha(clave(f.firmado_en), q.en)}`} href={`/perfil/textos/${f.id}`} />)}
      </Lista>
      <h2>{t("Todos los textos", "All texts")}</h2>
      <Lista>{(docs ?? []).map((d) => <Fila key={d.clave} t={d.nombre} href={`/legal/${d.clave}`} />)}</Lista>
    </>
  );
}

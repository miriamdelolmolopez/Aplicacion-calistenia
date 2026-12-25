import { yo } from "@/lib/yo";
import { firmadosPor } from "@/lib/firmas";
import { createAdminClient } from "@/lib/supabase/admin";
import { fecha, clave } from "@/lib/dia";
import { Atras, Fila, Lista } from "../../ui";

export default async function MisTextos() {
  const q = await yo();
  const { t } = q;
  const [firmas, { data: docs }] = await Promise.all([
    firmadosPor(q.id),
    createAdminClient().from("documentos_legales").select("clave, nombre").eq("activo", true).order("orden"),
  ]);
  return (
    <>
      <Atras href="/perfil" t={t("Perfil", "Profile")} />
      <h1>{t("Textos legales", "Legal texts")}</h1>
      <h2>{t("Aceptados por ti", "Accepted by you")}</h2>
      <Lista vacio={t("Todavía no has aceptado ningún texto", "You have not accepted any text yet")}>
        {firmas.map((f) => <Fila key={f.id} t={f.nombre} s={`${t("Aceptado el", "Accepted on")} ${fecha(clave(f.firmado_en), q.en)}`} href={`/perfil/textos/${f.id}`} />)}
      </Lista>
      <h2>{t("Todos los textos", "All texts")}</h2>
      <Lista>{(docs ?? []).map((d) => <Fila key={d.clave} t={d.nombre} href={`/legal/${d.clave}`} />)}</Lista>
    </>
  );
}

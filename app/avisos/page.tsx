import { yo } from "@/lib/yo";
import { createAdminClient } from "@/lib/supabase/admin";
import { volver } from "@/lib/volver";
import { diaLargo, hora } from "@/lib/dia";
import { Fila, Lista } from "../ui";
import { Boton } from "../Cliente";
import VolverAtras from "../VolverAtras";

async function vaciar() {
  "use server";
  const q = await yo();
  await createAdminClient().from("notificaciones").delete().eq("user_id", q.id);
  volver("/avisos", q.t("Avisos borrados", "Notices deleted"));
}

export default async function Avisos() {
  const q = await yo();
  const { t } = q;
  const db = createAdminClient();
  const { data } = await db.from("notificaciones").select("id, titulo, cuerpo, enlace, leida, creada_en").eq("user_id", q.id).order("creada_en", { ascending: false }).limit(50);
  // Al abrir la bandeja quedan como leídos (los nuevos todavía se ven marcados esta vez).
  const nuevos = (data ?? []).filter((n) => !n.leida).map((n) => n.id);
  if (nuevos.length) await db.from("notificaciones").update({ leida: true }).in("id", nuevos).eq("user_id", q.id);
  return (
    <>
      <VolverAtras texto={t("Volver", "Back")} />
      <h1>{t("Avisos", "Notices")}</h1>
      <Lista vacio={t("No tienes avisos", "No notices")}>
        {(data ?? []).map((n) => (
          <Fila key={n.id} t={n.titulo} href={n.enlace?.startsWith("/") ? n.enlace : undefined}
            s={[n.cuerpo, `${diaLargo(n.creada_en, q.en)} · ${hora(n.creada_en)}`].filter(Boolean).join(" · ")}
            d={n.leida ? undefined : <span className="pill">{t("Nuevo", "New")}</span>} />
        ))}
      </Lista>
      {!!data?.length && <form action={vaciar}><Boton clase="b x ancho" confirma={t("¿Borrar todos los avisos?", "Delete all notices?")}>{t("Borrar todos", "Delete all")}</Boton></form>}
    </>
  );
}

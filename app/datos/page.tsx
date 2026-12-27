import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { quien, yo } from "@/lib/yo";
import { after } from "next/server";
import { alOcurrir } from "@/lib/reglas";
import { darPrueba } from "@/lib/prueba";
import { createAdminClient } from "@/lib/supabase/admin";
import { enSoloLectura } from "@/lib/como";
import { volver } from "@/lib/volver";
import { pedirBorradoCuenta } from "../perfil/acciones";
import { Atras } from "../ui";
import { Boton } from "../Cliente";
import Alta from "./Alta";
import Campos, { COLUMNAS, leerDatos, type Datos } from "./Campos";

async function guardar(f: FormData) {
  "use server";
  // quien(), no yo(): los textos legales se firman después del alta.
  const q = await quien();
  if (!q) redirect("/entrar?error=cuenta");
  if (await enSoloLectura()) volver("/datos", q.t("Solo lectura", "Read only"));
  const db = createAdminClient();
  // Si solo se le pedía lo que faltaba, se guardan esas respuestas y no se toca lo demás.
  const leido = leerDatos(f);
  const d = q.faltan.length ? Object.fromEntries(Object.entries(leido).filter(([k]) => f.has(k === "como_conocio" ? "conocio_visto" : k))) : leido;
  const { error } = await db.from("profiles").update(d).eq("id", q.id);
  if (error) volver("/datos", q.t("No se ha podido guardar", "Could not save"));
  if (!q.completo || q.faltan.length) {
    if (!q.completo) {
      await darPrueba(q.id);
      after(() => alOcurrir(q.id, "alta"));
    }
    // Para que aparezcan ya el menú y los avisos.
    revalidatePath("/", "layout");
    redirect("/inicio");
  }
  volver("/datos", q.t("Guardado", "Saved"));
}

async function borrar() {
  "use server";
  const q = await yo();
  const r = await pedirBorradoCuenta();
  volver("/datos", r.ok ? q.t("Petición enviada a Miriam", "Request sent to Miriam") : q.t("No se ha podido enviar. Inténtalo de nuevo", "Could not send it. Try again"));
}

export default async function MisDatos() {
  const q = await quien();
  if (!q) redirect("/entrar?error=cuenta");
  if (q.faltaFirmar && q.completo) redirect("/firmar");
  const { t } = q;
  const db = createAdminClient();
  const { data } = await db.from("profiles").select(COLUMNAS).eq("id", q.id).single();
  if (q.faltan.length) return <Alta id={q.id} datos={(data ?? {}) as Datos} foto={null} inicial="" accion={guardar} solo={q.faltan} />;
  if (!q.completo && !q.esAdmin && !q.equipo) {
    const foto = q.foto ? (await db.storage.from("avatares").createSignedUrl(q.foto, 3600)).data?.signedUrl ?? null : null;
    return <Alta id={q.id} datos={(data ?? {}) as Datos} foto={foto} inicial={(q.nombre[0] ?? "·").toUpperCase()} accion={guardar} />;
  }
  return (
    <>
      {q.completo && <Atras href="/perfil" t={t("Perfil", "Profile")} />}
      <h1>{q.completo ? t("Mis datos", "My details") : t("Completa tus datos", "Complete your details")}</h1>
      <form action={guardar}>
        <Campos d={(data ?? {}) as Datos} en={q.en} req={!q.esAdmin} />
        <Boton clase="b ancho">{t("Guardar", "Save")}</Boton>
      </form>
      {q.completo && !q.esAdmin && (
        <form action={borrar} className="centro" style={{ marginTop: 24 }}>
          <Boton clase="atras" confirma={t("¿Pedir que se borre tu cuenta?", "Ask to delete your account?")}>{t("Pedir que se borre mi cuenta", "Request account deletion")}</Boton>
        </form>
      )}
    </>
  );
}

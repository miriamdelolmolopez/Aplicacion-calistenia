import TamanoLetra from "../TamanoLetra";
import { cambiarVista } from "./vista";
import { redirect } from "next/navigation";
import { yo } from "@/lib/yo";
import { createAdminClient } from "@/lib/supabase/admin";
import { Fila, Lista } from "../ui";
import { Boton } from "../Cliente";
import Foto from "./Foto";
import { cerrarSesion } from "./salir";

export default async function Perfil() {
  const q = await yo();
  if (q.esAdmin) redirect("/admin/perfil");
  const { t } = q;
  const foto = q.foto ? (await createAdminClient().storage.from("avatares").createSignedUrl(q.foto, 3600)).data?.signedUrl : null;
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <div className="avatar">{foto ? <img src={foto} alt="" /> : (q.nombre[0] ?? "·").toUpperCase()}</div>
      <Foto en={q.en} />
      <h1 className="centro">{t("Hola", "Hi")}, {q.nombre}</h1>
      {q.equipo && q.rol !== "coach" && <form action={cambiarVista} style={{ marginBottom: 14 }}><Boton clase="b ancho">{q.gestion ? t("Volver a mi parte de alumno/a", "Back to my student area") : t("Ir a gestión", "Go to management")}</Boton></form>}
      <Lista>
        <Fila t={t("Mis datos", "My details")} href="/datos" />
        <Fila t={t("Notificaciones", "Notifications")} href="/perfil/avisos" />
        {!q.esAdmin && <Fila t={t("Mis pagos", "My payments")} href="/perfil/pagos" />}
        <Fila t={t("Cambiar contraseña", "Change password")} href="/perfil/contrasena" />
        <Fila t={t("Textos legales", "Legal texts")} href="/perfil/textos" />
        <Fila t={t("Añadir a la pantalla de inicio", "Add to home screen")} href="/perfil/instalar" />
      </Lista>
      <div className="tarj" style={{ margin: "12px 0" }}><TamanoLetra en={q.en} /></div>
      <form action={cerrarSesion}><Boton clase="b x ancho">{t("Cerrar sesión", "Sign out")}</Boton></form>
    </>
  );
}

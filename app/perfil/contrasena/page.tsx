import { yo } from "@/lib/yo";
import { Atras } from "../../ui";
import Formulario from "./Formulario";

export default async function Contrasena() {
  const q = await yo();
  return (
    <>
      <Atras href={q.esAdmin ? "/admin/perfil/seguridad" : "/perfil"} t={q.t("Volver", "Back")} />
      <h1>{q.t("Cambiar contraseña", "Change password")}</h1>
      <Formulario en={q.en} />
    </>
  );
}

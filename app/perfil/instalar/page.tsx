import { headers } from "next/headers";
import { yo } from "@/lib/yo";
import { Atras } from "../../ui";
import { Pasos } from "../../Instalar";

export default async function ComoInstalar() {
  const q = await yo();
  const android = /Android/.test((await headers()).get("user-agent") ?? "");
  return (
    <>
      <Atras href="/perfil" t={q.t("Perfil", "Profile")} />
      <h1>{q.t("Añadir a la pantalla de inicio", "Add to home screen")}</h1>
      <Pasos en={q.en} inicial={android ? "android" : "iphone"} />
    </>
  );
}

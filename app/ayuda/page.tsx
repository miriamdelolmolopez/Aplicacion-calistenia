import { redirect } from "next/navigation";

// La sección de ayuda ya no existe.
export default function Ayuda() {
  redirect("/inicio");
}

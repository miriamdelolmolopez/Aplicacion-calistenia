import { redirect } from "next/navigation";

// Ajustes ya no existe como apartado: todo está en el perfil.
export default function Ajustes() {
  redirect("/admin/perfil");
}

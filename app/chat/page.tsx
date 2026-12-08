import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import BarraSuperior from "../BarraSuperior";
import formularios from "../formularios.module.css";
import Chat from "./Chat";

export const metadata = { title: "Chats" };

// Chats del alumno: sus conversaciones con su entrenador y los grupos en los que está.
export default async function ChatsAlumno() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/entrar");
  return (
    <main className={formularios.pagina} style={{ maxWidth: 960 }}>
      <BarraSuperior izquierda={{ href: "/inicio", texto: "volver" }} />
      <Chat esEntrenador={false} />
    </main>
  );
}

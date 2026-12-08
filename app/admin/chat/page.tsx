import { requireAdmin } from "@/lib/admin";
import styles from "../admin.module.css";
import Chat from "../../chat/Chat";

export const metadata = { title: "Chats · Administración" };

// Chats del entrenador: sus conversaciones privadas con alumnos y sus grupos.
// Ocupa toda la pantalla, sin tarjeta ni título propio (el título ya sale en la barra de arriba).
export default async function ChatsAdmin() {
  await requireAdmin();
  return (
    <main className={styles.pagina} style={{ maxWidth: "none", padding: 0, gap: 0, minHeight: 0, ["--chat-alto" as string]: "calc(100dvh - 68px)", ["--chat-alto-movil" as string]: "calc(100dvh - 125px)" }}>
      <Chat esEntrenador />
    </main>
  );
}

import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// Se da una sola vez, al completar sus datos quien llegó por un enlace de prueba.
export async function darPrueba(userId: string) {
  const db = createAdminClient();
  const { data } = await db.auth.admin.getUserById(userId);
  const codigo = data.user?.user_metadata?.codigo;
  if (typeof codigo !== "string" || !codigo) return;
  const { error } = await db.rpc("usar_enlace_prueba", { p_user: userId, p_codigo: codigo });
  if (error) console.error("prueba gratis:", error.message);
}

import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type Recuperable = { id: string; hasta: string; bono_id: string | null; creditos: number; credito_de: string | null };

// Clases de plaza fija canceladas a tiempo que todavía se pueden recuperar en otro hueco.
export async function recuperables(userId: string): Promise<Recuperable[]> {
  const { data } = await createAdminClient().rpc("recuperables", { p_user: userId });
  return (data ?? []) as Recuperable[];
}

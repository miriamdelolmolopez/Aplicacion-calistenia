"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Apunta que quien tiene la sesión abierta está usando la app ahora (archivo 136). Si falta la columna, no pasa nada.
export async function latido(): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const yo = data?.claims?.sub as string | undefined;
  if (!yo) return;
  await createAdminClient().from("profiles").update({ visto_en: new Date().toISOString() }).eq("id", yo);
}

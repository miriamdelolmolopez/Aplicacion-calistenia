import "server-only";
import { admin } from "@/lib/yo";
import { createClient } from "@/lib/supabase/server";
import { duenoDeLeads } from "./datos";

// Solo entra la cuenta Superadmin (Miriam). Devuelve también de quién son los leads (la entrenadora principal).
export async function requireLeads() {
  const q = await admin();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return { supabase, user: { id: q.id, email: (data?.claims?.email as string | undefined) ?? null }, duenoId: await duenoDeLeads() };
}

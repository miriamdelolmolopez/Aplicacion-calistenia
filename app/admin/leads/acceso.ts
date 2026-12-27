import "server-only";
import { admin } from "@/lib/yo";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { duenoDeLeads } from "./datos";

// Entra quien tenga acceso a «Leads». Devuelve también de quién son los leads (la entrenadora principal).
export async function requireLeads(nivel: "ver" | "editar" = "ver") {
  const q = await admin("Leads", nivel);
  // El equipo lee con la llave del servidor: las reglas de la base solo dejan pasar a la dueña.
  const supabase = q.esAdmin ? await createClient() : createAdminClient();
  const { data } = await (await createClient()).auth.getClaims();
  return { supabase, user: { id: q.id, email: (data?.claims?.email as string | undefined) ?? null }, duenoId: await duenoDeLeads() };
}

"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function cerrarSesion() {
  await (await createClient()).auth.signOut();
  redirect("/entrar");
}

"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Estado } from "../acciones";
import { colorValido } from "../leads/tipos";

export async function cambiarColor(tabla: "equipo_roles" | "centros", id: string, color: string): Promise<Estado> {
  const { user } = await requireAdmin("equipo");
  if ((tabla !== "equipo_roles" && tabla !== "centros") || !colorValido(color)) return { error: "No se puede." };
  const { error } = await createAdminClient().from(tabla).update({ color }).eq("id", id).eq("creado_por", user.id);
  if (error) return { error: error.code === "PGRST204" ? "Falta ejecutar el archivo 142 en Supabase." : "No se ha podido guardar." };
  revalidatePath("/admin/equipo");
  revalidatePath("/admin/equipo/centros");
  revalidatePath("/admin/equipo/roles");
  return {};
}

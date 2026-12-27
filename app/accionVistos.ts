"use server";

import { quien } from "@/lib/yo";
import { createAdminClient } from "@/lib/supabase/admin";
import { seccionDe } from "@/lib/secciones";

// Al entrar en una sección, sus avisos quedan como vistos (se quita el número rojo).
export async function marcarVistos(seccion: string): Promise<boolean> {
  const q = await quien();
  if (!q) return false;
  const db = createAdminClient();
  const { data } = await db.from("notificaciones").select("id, tipo, enlace").eq("user_id", q.id).eq("leida", false).limit(500);
  const ids = (data ?? []).filter((n) => seccionDe(n.tipo, n.enlace) === seccion).map((n) => n.id);
  if (ids.length) await db.from("notificaciones").update({ leida: true }).in("id", ids).eq("user_id", q.id);
  return ids.length > 0;
}

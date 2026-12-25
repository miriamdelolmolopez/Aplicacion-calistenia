"use server";

import { admin, exigirCliente } from "@/lib/yo";
import type { Serie } from "@/lib/entreno-datos";

// Las series de un entreno, para enseñarlas dentro de la ventana del historial.
export async function seriesDe(persona: string, entreno: string) {
  const q = await admin("Clientes");
  await exigirCliente(q, persona);
  const { data: e } = await q.db.from("entrenos").select("resumen").eq("id", entreno).eq("user_id", persona).maybeSingle();
  if (!e) return null;
  const { data } = await q.db.from("entreno_series").select("*").eq("entreno_id", entreno).order("orden_ejercicio").order("numero");
  return { series: (data ?? []) as Serie[], resumen: e.resumen as { valoracion?: string; esfuerzo?: number } | null };
}

"use server";

import { redirect } from "next/navigation";
import { yo } from "@/lib/yo";
import { uuid, volver } from "@/lib/volver";
import { createAdminClient } from "@/lib/supabase/admin";
import { iniciarEntreno } from "../entreno/acciones";
import { onlinePendienteDePago } from "@/lib/pendientePago";
import { guardarDiasEntreno } from "../notificaciones/acciones";

export async function guardarDias(f: FormData) {
  const q = await yo();
  const { ok } = await guardarDiasEntreno(f.getAll("dia").map(Number));
  volver("/rutina", ok ? q.t("Guardado", "Saved") : q.t("No se ha podido guardar", "It could not be saved"));
}

export async function empezar(f: FormData) {
  const q = await yo();
  const sesion = uuid(f, "sesion");
  const db = createAdminClient();
  // Solo se puede empezar una rutina propia y publicada.
  const { data } = await db.from("rutina_sesiones").select("id, rutinas!inner(user_id, estado)").eq("id", sesion).eq("rutinas.user_id", q.id).eq("rutinas.estado", "publicada").maybeSingle();
  if (!data) redirect("/rutina");
  const r = await iniciarEntreno(sesion);
  if (!r.ok) {
    const { data: abierto } = await db.from("entrenos").select("id").eq("user_id", q.id).eq("estado", "en_curso").maybeSingle();
    if (abierto) volver(`/entreno/${abierto.id}`, q.t("Termina antes este entreno", "Finish this workout first"));
    if (await onlinePendienteDePago(q.id)) volver("/rutina", q.t("Tu tarifa online está pendiente de pago", "Your online plan is awaiting payment"));
    volver("/rutina", q.t("No se ha podido empezar", "Could not start"));
  }
  redirect(`/entreno/${r.id}`);
}

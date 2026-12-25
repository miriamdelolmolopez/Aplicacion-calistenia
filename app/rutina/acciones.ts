"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { yo } from "@/lib/yo";
import { uuid, volver } from "@/lib/volver";
import { createAdminClient } from "@/lib/supabase/admin";
import { iniciarEntreno } from "../entreno/acciones";
import type { Opciones } from "@/lib/entreno-datos";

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
    volver("/rutina", q.t("No se ha podido empezar", "Could not start"));
  }
  const op: Opciones = {};
  for (const [k, v] of f.entries()) {
    const [campo, ej] = k.split(":");
    if (!ej || !/^[0-9a-f-]{36}$/i.test(ej)) continue;
    const o = (op[ej] ??= {});
    if (campo === "m" && ["reps", "segundos", "distancia"].includes(String(v))) o.m = v as "reps";
    if (campo === "x" && ["peso", "asistencia", "nada"].includes(String(v))) o.x = v as "peso";
    if (campo === "d") o.d = Math.min(600, Math.max(0, Number(v) || 0));
  }
  (await cookies()).set("op-" + r.id, JSON.stringify(op).slice(0, 3800), { maxAge: 86400, path: "/entreno", sameSite: "lax" });
  redirect(`/entreno/${r.id}`);
}

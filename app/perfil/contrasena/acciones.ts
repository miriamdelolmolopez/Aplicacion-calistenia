"use server";

import { createClient } from "@supabase/supabase-js";
import { quien } from "@/lib/yo";
import { createAdminClient } from "@/lib/supabase/admin";
import { enSoloLectura } from "@/lib/como";
import { pedirRecuperacion } from "../../recuperar/acciones";

export type Resultado = { ok: boolean; texto: string } | null;

async function correoMio() {
  const q = await quien();
  if (!q || (await enSoloLectura())) return null;
  const { data } = await createAdminClient().from("profiles").select("email").eq("id", q.id).single();
  return data?.email ? { q, email: data.email as string } : null;
}

export async function cambiarContrasena(_: Resultado, f: FormData): Promise<Resultado> {
  const yo = await correoMio();
  if (!yo) return { ok: false, texto: "No se puede cambiar ahora" };
  const { t } = yo.q;
  const actual = String(f.get("actual") ?? "");
  const nueva = String(f.get("nueva") ?? "");
  if (nueva.length < 8) return { ok: false, texto: t("La contraseña nueva necesita al menos 8 caracteres", "The new password needs at least 8 characters") };
  if (nueva !== String(f.get("repetida") ?? "")) return { ok: false, texto: t("Las dos contraseñas nuevas no coinciden", "The two new passwords do not match") };
  // Se comprueba la actual con una conexión aparte, sin tocar la sesión abierta.
  const prueba = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: mala } = await prueba.auth.signInWithPassword({ email: yo.email, password: actual });
  if (mala) return { ok: false, texto: t("La contraseña actual no es correcta", "Your current password is not right") };
  await prueba.auth.signOut({ scope: "local" });
  const { error } = await createAdminClient().auth.admin.updateUserById(yo.q.id, { password: nueva });
  return error ? { ok: false, texto: t("No se ha podido cambiar", "Could not change it") } : { ok: true, texto: t("Contraseña cambiada", "Password changed") };
}

export async function noLaRecuerdo(): Promise<Resultado> {
  const yo = await correoMio();
  if (!yo) return { ok: false, texto: "No se puede enviar ahora" };
  const { t, en } = yo.q;
  const r = await pedirRecuperacion(yo.email, en ? "en" : "es");
  if (r.estado === "fallo") return { ok: false, texto: t("No se ha podido enviar el correo", "Could not send the email") };
  return { ok: true, texto: r.estado === "espera" ? t("Acabas de pedirlo: espera un minuto", "You just asked: wait a minute") : t(`Te he enviado un correo a ${yo.email} para elegir otra`, `We emailed ${yo.email} a link to choose a new one`) };
}

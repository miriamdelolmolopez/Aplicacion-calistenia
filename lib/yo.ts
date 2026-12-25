import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { equipoDe, type Equipo } from "@/lib/equipo";
import { porFirmar } from "@/lib/firmas";

export type T = (es: string, en: string) => string;

// Quién está usando CalisCoach y qué tiene contratado. Se comprueba siempre en el servidor.
export const quien = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub as string | undefined;
  if (!id) return null;
  const db = createAdminClient();
  const [{ data: p }, { data: bonos }, { data: online }, { count: futuras }] = await Promise.all([
    db.from("profiles").select("id, rol, email, nombre, idioma, datos_completos, foto_path, excluidos_admin").eq("id", id).maybeSingle(),
    db.from("bonos").select("servicio").eq("user_id", id).in("estado", ["activo", "en_cola", "agotado"]),
    db.rpc("tiene_plan_online", { p_user: id }),
    db.from("reservas").select("id, sesiones_clase!inner(empieza_en)", { count: "exact", head: true }).eq("user_id", id).eq("estado", "reservada").gte("sesiones_clase.empieza_en", new Date().toISOString()),
  ]);
  if (!p || p.rol === "archivado") return null;
  const equipo: Equipo | null = p.rol === "coach" && p.email ? await equipoDe(p.email as string) : null;
  const en = p.idioma === "en";
  const t: T = (es, ing) => (en ? ing : es);
  return {
    id,
    rol: p.rol as string,
    nombre: (p.nombre as string | null) ?? "",
    completo: !!p.datos_completos,
    foto: p.foto_path as string | null,
    esAdmin: p.rol === "admin",
    // Alumnado con textos legales sin firmar (nuevos o cambiados).
    faltaFirmar: p.rol !== "admin" && !equipo && (await porFirmar(id)).length > 0,
    equipo,
    reservas: (bonos ?? []).some((b) => b.servicio !== "online") || !!futuras,
    online: !!online,
    en,
    t,
  };
});

export async function yo() {
  const q = await quien();
  if (!q) redirect("/entrar?error=cuenta"); // sin sesión, o cuenta archivada
  if (q.faltaFirmar) redirect("/firmar");
  return q;
}

export type Seccion = "Clientes" | "Entrenamiento" | "Reservas" | "Tarifas" | "Informes" | "Equipo";
type Quien = NonNullable<Awaited<ReturnType<typeof quien>>>;

export function puede(q: Quien, seccion: Seccion, nivel: "ver" | "editar" = "ver") {
  if (q.esAdmin) return true;
  const n = q.equipo?.permisos[seccion];
  // Informes enseña totales de todo el negocio: no se abre a quien solo lleva sus clientes.
  if (seccion === "Informes" && q.equipo?.soloSusClientes) return false;
  return n === "editar" || (n === "ver" && nivel === "ver");
}

// Sin sección, solo entra la cuenta Superadmin. Con sección, también quien tenga ese permiso en Equipo.
export async function admin(seccion?: Seccion, nivel: "ver" | "editar" = "ver") {
  const q = await yo();
  if (!q.esAdmin && !(seccion && puede(q, seccion, nivel))) redirect(q.equipo ? "/admin/mas?m=" + encodeURIComponent("No tienes permiso para eso") : "/inicio");
  return { ...q, db: createAdminClient(), duenaId: q.equipo?.duenaId ?? q.id };
}

// Para quien solo lleva sus clientes (o no es Superadmin): la persona tiene que ser un cliente que le toque.
export async function exigirCliente(q: Quien, persona: string) {
  if (q.esAdmin) return;
  const { data } = await createAdminClient().from("profiles").select("rol").eq("id", persona).maybeSingle();
  const cliente = !!data && !["admin", "coach", "archivado"].includes(data.rol as string);
  if (!cliente || (q.equipo?.soloSusClientes && !q.equipo.clientes.has(persona))) redirect("/admin/mas?m=" + encodeURIComponent("Ese cliente no está asignado a ti"));
}

// Lo mismo a partir de un bono, pago, reserva, rutina… (si no es de nadie, pasa).
export async function exigirDuenoDe(q: Quien, tabla: "bonos" | "pagos" | "reservas" | "rutinas" | "lista_espera" | "plantilla_fijas", id: string) {
  if (q.esAdmin) return;
  const { data } = await createAdminClient().from(tabla).select("user_id").eq("id", id).maybeSingle();
  if (data?.user_id) await exigirCliente(q, data.user_id as string);
}

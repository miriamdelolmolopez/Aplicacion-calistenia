import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { equipoDe, type Equipo } from "@/lib/equipo";
import { porFirmar } from "@/lib/firmas";
import { usoImagen } from "@/lib/imagen";
import { estadoDe } from "@/lib/acceso";
import { hoy } from "@/lib/dia";
import { enSoloLectura } from "@/lib/como";
import { COLUMNAS_ALTA, queFalta, type Pantalla } from "@/lib/faltan";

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
    db.from("bonos").select("id, servicio, estado, caduca_en").eq("user_id", id).neq("estado", "anulado"),
    db.rpc("tiene_plan_online", { p_user: id }),
    db.from("reservas").select("id, sesiones_clase!inner(empieza_en)", { count: "exact", head: true }).eq("user_id", id).eq("estado", "reservada").gte("sesiones_clase.empieza_en", new Date().toISOString()),
  ]);
  if (!p || p.rol === "archivado") return null;
  const equipo: Equipo | null = p.rol !== "admin" && p.email ? await equipoDe(p.email as string) : null;
  // Un alumno/a con rol en el equipo elige en su Perfil si está en su parte de alumno/a o en gestión.
  const gestion = p.rol === "admin" || (!!equipo && (p.rol === "coach" || (await cookies()).get("vista")?.value === "gestion"));
  const en = p.idioma === "en";
  // Pagos sin hacer, sean a plazos o de una vez. Sin fecha de vencimiento, cuenta el día en que se apuntó.
  const { data: pendientes } = await db.from("pagos").select("bono_id, vence_en, creado_en").eq("user_id", id).eq("estado", "pendiente");
  const plazos = (pendientes ?? []).map((x) => ({ bono_id: x.bono_id as string | null, vence_en: (x.vence_en as string | null) ?? String(x.creado_en).slice(0, 10) }));
  const ahora = new Date();
  // A quien ya estaba dentro y le faltan datos nuevos se le piden, solo las pantallas que necesite.
  let faltan: Pantalla[] = [];
  if (p.datos_completos && p.rol !== "admin" && p.rol !== "coach" && !gestion && !(await enSoloLectura())) {
    const { data: ficha } = await db.from("profiles").select(COLUMNAS_ALTA).eq("id", id).maybeSingle();
    if (ficha) faltan = queFalta(ficha as unknown as Record<string, unknown>);
  }
  const conReservas = estadoDe(false, bonos ?? [], plazos, ahora, hoy());
  let planOnline = estadoDe(true, bonos ?? [], plazos, ahora, hoy());
  // El plan online puede venir también por otra vía (regalo, combo): manda lo que diga la base de datos.
  if (online && (planOnline === "no" || planOnline === "caducado")) planOnline = "vigente";
  const t: T = (es, ing) => (en ? ing : es);
  return {
    id,
    rol: p.rol as string,
    nombre: (p.nombre as string | null) ?? "",
    completo: !!p.datos_completos,
    foto: p.foto_path as string | null,
    esAdmin: p.rol === "admin",
    // Alumnado con textos legales sin firmar (nuevos o cambiados).
    faltaFirmar: p.rol !== "admin" && p.rol !== "coach" && ((await porFirmar(id)).length > 0 || (await usoImagen(id)) === null),
    faltan,
    equipo,
    gestion,
    reservas: conReservas !== "no" || !!futuras,
    online: planOnline !== "no",
    conReservas,
    planOnline,
    en,
    t,
  };
});

export async function yo() {
  const q = await quien();
  if (!q) redirect("/entrar?error=cuenta"); // sin sesión, o cuenta archivada
  if (q.faltaFirmar) redirect("/firmar");
  if (q.faltan.length) redirect("/datos");
  return q;
}

export type Seccion = "Leads" | "Clientes" | "Reservas" | "Entrenamiento" | "Tarifas" | "Pagos" | "Informes" | "Equipo" | "Automatizaciones";
type Quien = NonNullable<Awaited<ReturnType<typeof quien>>>;

export function puede(q: Quien, seccion: Seccion, nivel: "ver" | "editar" = "ver") {
  if (q.esAdmin) return true;
  const n = q.equipo?.permisos[seccion];
  // Informes, Leads y Automatizaciones son de todo el negocio: no se abren a quien solo lleva sus clientes.
  if (["Informes", "Leads", "Automatizaciones"].includes(seccion) && q.equipo?.soloSusClientes) return false;
  return n === "editar" || (n === "ver" && nivel === "ver");
}

// Sin sección, solo entra la cuenta Superadmin. Con sección, también quien tenga ese permiso en Equipo.
export async function admin(seccion?: Seccion, nivel: "ver" | "editar" = "ver") {
  const q = await yo();
  if (!q.esAdmin && !(seccion && puede(q, seccion, nivel))) redirect(q.equipo ? "/admin/mas?m=" + encodeURIComponent("No tienes permiso para eso") : "/inicio");
  const db = createAdminClient();
  // Todas las cuentas de administración comparten el equipo de la primera (la dueña).
  const duena = q.esAdmin ? ((await db.from("profiles").select("id").eq("rol", "admin").order("creado_en").limit(1)).data?.[0]?.id as string | undefined) : q.equipo?.duenaId;
  return { ...q, db, duenaId: duena ?? q.id };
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

// Las cuentas de quien está en el equipo (correo, enlace de acceso, borrado) solo las toca la Superadmin.
export async function exigirNoEquipo(q: Quien, persona: string) {
  if (q.esAdmin) return;
  const db = createAdminClient();
  const { data: p } = await db.from("profiles").select("email").eq("id", persona).maybeSingle();
  if (!p?.email) return;
  const { count } = await db.from("equipo_miembros").select("id", { count: "exact", head: true }).eq("email", String(p.email).toLowerCase());
  if (count) redirect("/admin/mas?m=" + encodeURIComponent("Esa cuenta es del equipo: solo la puede cambiar la Superadmin"));
}

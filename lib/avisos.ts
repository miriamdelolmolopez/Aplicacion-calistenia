import "server-only";
import { enviarCorreo } from "./email";
import { notificarApp } from "./notificaciones";
import { deClase } from "./config-reservas";
import { correoCancelacionAlumno,
  correoCancelacionParaAdmin,
  correoClaseCancelada,
  correoMinimoNoAlcanzado,
  correoPlazaLiberada,
  correoReserva,
  correoReservaParaAdmin,
  fechaHora,
  type Idioma,
} from "./plantillas-email";
import { createAdminClient } from "./supabase/admin";

// Avisos por email. Ninguna función lanza errores: un correo que falla no puede
// romper una reserva ni una cancelación.
//
// Esenciales (se envían siempre): plaza liberada y clase cancelada.
// Opcionales (la persona puede desactivarlos en su cuenta): confirmación de reserva
// y bono a punto de caducar.

export type Persona = {
  id: string;
  email: string | null;
  nombre: string | null;
  idioma: Idioma;
  avisos_reserva: boolean;
  avisos_bono: boolean;
  avisos_recordatorio: boolean;
  avisos_novedades: boolean;
  avisos_cancelacion: boolean;
  avisos_bono_clases: boolean;
  avisos_inactividad: boolean;
  avisos_cumpleanos: boolean;
};

type Clase = {
  id: string;
  empieza_en: string;
  estado: string;
  motivo_cancelacion: string | null;
  tipos_clase: { nombre: string; minimo_alumnos: number } | null;
};

// Las cuentas de prueba (example.com) no reciben correos reales.
export const enviable = (email: string | null): email is string =>
  !!email && !email.toLowerCase().endsWith("@example.com");

export async function personas(ids: string[]): Promise<Persona[]> {
  if (ids.length === 0) return [];
  const admin = createAdminClient();
  const completo = await admin
    .from("profiles")
    .select("id, email, nombre, idioma, avisos_reserva, avisos_bono, avisos_recordatorio, avisos_novedades, avisos_cancelacion, avisos_bono_clases, avisos_inactividad, avisos_cumpleanos")
    .in("id", ids);
  if (!completo.error) return (completo.data ?? []) as Persona[];
  // Si todavía falta el archivo 073 en Supabase, se leen las columnas de siempre y los avisos nuevos cuentan como activados.
  const { data } = await admin.from("profiles").select("id, email, nombre, idioma, avisos_reserva, avisos_bono, avisos_recordatorio, avisos_novedades").in("id", ids);
  return ((data ?? []) as Persona[]).map((p) => ({ ...p, avisos_cancelacion: p.avisos_reserva, avisos_bono_clases: p.avisos_bono, avisos_inactividad: p.avisos_novedades, avisos_cumpleanos: true }));
}

async function clase(sesionId: string): Promise<Clase | null> {
  const { data } = await createAdminClient()
    .from("sesiones_clase")
    .select("id, empieza_en, estado, motivo_cancelacion, tipos_clase(nombre, minimo_alumnos)")
    .eq("id", sesionId)
    .maybeSingle();
  return (data as unknown as Clase | null) ?? null;
}

const info = (c: Clase) => ({ nombre: c.tipos_clase?.nombre ?? "Clase", empieza_en: c.empieza_en });

export async function protegido(nombre: string, tarea: () => Promise<void>) {
  try {
    await tarea();
  } catch (error) {
    console.warn("[avisos] %s: %s", nombre, String(error));
  }
}

// Confirmación de reserva (opcional).
export function avisarReserva(userId: string, sesionId: string) {
  return protegido("reserva", async () => {
    const [[persona], c] = await Promise.all([personas([userId]), clase(sesionId)]);
    if (!persona || !c) return;
    await notificarApp(userId, {
      tipo: "reserva",
      titulo: persona.idioma === "en" ? "Your spot is booked" : "Tu plaza está reservada",
      cuerpo: `${info(c).nombre} · ${fechaHora(c.empieza_en, persona.idioma)}`,
      enlace: "/clases/mis-reservas",
    });
    if (!enviable(persona.email) || !persona.avisos_reserva) return;
    await enviarCorreo(
      correoReserva({ para: persona.email, idioma: persona.idioma, nombrePersona: persona.nombre ?? "", clase: info(c) }),
    );
  });
}

// Si al cancelar esa reserva queda una clase por recuperar, hasta cuándo.
async function plazoRecuperar(userId: string, sesionId: string): Promise<string | null> {
  const db = createAdminClient();
  const { data: r } = await db.from("reservas").select("estado, recuperar_hasta, recupera").eq("user_id", userId).eq("sesion_id", sesionId).order("cancelada_en", { ascending: false, nullsFirst: false }).limit(1).maybeSingle();
  if (!r || r.estado === "cancelada_tarde") return null;
  if (!r.recupera) return r.recuperar_hasta;
  const { data: o } = await db.from("reservas").select("recuperar_hasta").eq("id", r.recupera).maybeSingle();
  return o?.recuperar_hasta ?? null;
}

// Confirmación de que la persona ha cancelado su reserva (opcional).
export function avisarCancelacionAlumno(userId: string, sesionId: string, devuelta: boolean) {
  return protegido("cancelación", async () => {
    const [[persona], c] = await Promise.all([personas([userId]), clase(sesionId)]);
    if (!persona || !c) return;
    const recuperaHasta = await plazoRecuperar(userId, sesionId);
    await notificarApp(userId, {
      tipo: "cancelacion",
      titulo: persona.idioma === "en" ? "Booking cancelled" : "Reserva cancelada",
      cuerpo: `${info(c).nombre} · ${fechaHora(c.empieza_en, persona.idioma)} · ${
        recuperaHasta ? (persona.idioma === "en" ? "you can rebook it in another class" : "puedes recuperarla en otro hueco") : devuelta ? (persona.idioma === "en" ? "the class is returned to you" : "se te devuelve la clase") : persona.idioma === "en" ? "the class is not returned" : "la clase no se devuelve"
      }`,
      enlace: "/clases/mis-reservas",
    });
    if (!enviable(persona.email) || !persona.avisos_cancelacion) return;
    await enviarCorreo(
      correoCancelacionAlumno({ para: persona.email, idioma: persona.idioma, nombrePersona: persona.nombre ?? "", clase: info(c), devuelta, recuperaHasta }),
    );
  });
}

export type AvisoAdmin = "admin_avisa_reserva" | "admin_avisa_cancelacion" | "admin_avisa_minimo" | "admin_avisa_regalos" | "admin_avisa_borrado" | "admin_avisa_caducan";

// Las administradoras, y si cada una quiere este aviso también por correo (lo de la aplicación lo decide
// notificarApp). Lo que no existe o no se ha tocado cuenta como activado.
export async function administradoras(aviso: AvisoAdmin): Promise<{ id: string; email: string; nombre: string | null; quiereCorreo: boolean }[]> {
  const { data } = await createAdminClient().from("profiles").select("*").eq("rol", "admin");
  return ((data ?? []) as unknown as Record<string, unknown>[])
    .filter((a) => enviable(a.email as string | null))
    .map((a) => ({ id: a.id as string, email: a.email as string, nombre: (a.nombre as string | null) ?? null, quiereCorreo: a[aviso] !== false }));
}

async function datosParaAdmin(userId: string, sesionId: string) {
  const admin = createAdminClient();
  const [{ data: p }, { data: s }, { count }] = await Promise.all([
    admin.from("profiles").select("nombre, apellidos, email, rol").eq("id", userId).maybeSingle(),
    admin.from("sesiones_clase").select("id, empieza_en, plazas, tipos_clase(nombre)").eq("id", sesionId).maybeSingle(),
    admin.from("reservas").select("id", { count: "exact", head: true }).eq("sesion_id", sesionId).eq("estado", "reservada"),
  ]);
  if (!p || !s) return null;
  const sesion = s as unknown as { empieza_en: string; plazas: number; tipos_clase: { nombre: string } | null };
  return {
    persona: [p.nombre, p.apellidos].filter(Boolean).join(" ") || p.email || "Una persona",
    prueba: p.rol === "invitado",
    clase: { nombre: sesion.tipos_clase?.nombre ?? "Clase", empieza_en: sesion.empieza_en },
    apuntados: count ?? 0,
    plazas: sesion.plazas,
  };
}

// Aviso a Miriam: alguien ha reservado una clase.
export function avisarAdminReserva(userId: string, sesionId: string) {
  return protegido("reserva (admin)", async () => {
    const [admins, d] = await Promise.all([administradoras("admin_avisa_reserva"), datosParaAdmin(userId, sesionId)]);
    if (!d) return;
    await notificarApp(admins.map((a) => a.id), {
      tipo: "admin_reserva",
      titulo: d.prueba ? `Clase de prueba: ${d.persona}` : `Nueva reserva: ${d.persona}`,
      cuerpo: `${d.clase.nombre} · ${fechaHora(d.clase.empieza_en, "es")} · ${d.apuntados}/${d.plazas}`,
      enlace: "/admin/reservas?v=historial",
    });
    for (const a of admins.filter((x) => x.quiereCorreo)) {
      await enviarCorreo(correoReservaParaAdmin({ para: a.email, persona: d.persona, prueba: d.prueba, clase: d.clase, apuntados: d.apuntados, plazas: d.plazas }));
    }
  });
}

// Aviso a Miriam: alguien ha cancelado su reserva.
export function avisarAdminCancelacion(userId: string, sesionId: string, devuelta: boolean) {
  return protegido("cancelación (admin)", async () => {
    const [admins, d] = await Promise.all([administradoras("admin_avisa_cancelacion"), datosParaAdmin(userId, sesionId)]);
    if (!d) return;
    await notificarApp(admins.map((a) => a.id), {
      tipo: "admin_cancelacion",
      titulo: `Reserva cancelada: ${d.persona}`,
      cuerpo: `${d.clase.nombre} · ${fechaHora(d.clase.empieza_en, "es")} · ${d.apuntados}/${d.plazas}`,
      enlace: "/admin/reservas?v=historial",
    });
    for (const a of admins.filter((x) => x.quiereCorreo)) {
      await enviarCorreo(correoCancelacionParaAdmin({ para: a.email, persona: d.persona, clase: d.clase, apuntados: d.apuntados, plazas: d.plazas, devuelta }));
    }
  });
}

// Plaza liberada: se avisa a toda la lista de espera de esa clase (esencial).
export function avisarPlazaLiberada(sesionId: string) {
  return protegido("plaza liberada", async () => {
    const admin = createAdminClient();
    const c = await clase(sesionId);
    if (!c || c.estado !== "programada" || new Date(c.empieza_en) <= new Date()) return;

    const { data: espera } = await admin
      .from("lista_espera")
      .select("user_id")
      .eq("sesion_id", sesionId)
      .order("creado_en");
    const lista = await personas((espera ?? []).map((e) => e.user_id));
    if (lista.length === 0) return;

    const { data: ajuste } = await admin.from("ajustes").select("valor").eq("clave", "espera_prioridad_horas").maybeSingle();
    const horas = Number(ajuste?.valor ?? 2) || 2;

    for (const p of lista) {
      await notificarApp(p.id, {
        tipo: "plaza_liberada",
        titulo: p.idioma === "en" ? "A spot has opened up" : "Se ha liberado una plaza",
        cuerpo: `${info(c).nombre} · ${fechaHora(c.empieza_en, p.idioma)}`,
        enlace: "/clases",
        ref: `${sesionId}:${new Date().toISOString().slice(0, 13)}`,
      });
      if (!enviable(p.email)) continue;
      await enviarCorreo(
        correoPlazaLiberada({ para: p.email, idioma: p.idioma, nombrePersona: p.nombre ?? "", clase: info(c), horasPrioridad: horas }),
      );
    }
  });
}

// Antes de cancelar una clase hay que anotar quién estaba en la lista de espera,
// porque la cancelación la vacía.
export async function personasEnEspera(sesionId: string): Promise<string[]> {
  try {
    const { data } = await createAdminClient().from("lista_espera").select("user_id").eq("sesion_id", sesionId);
    return (data ?? []).map((e) => e.user_id);
  } catch {
    return [];
  }
}

// Clase cancelada (esencial): a las personas apuntadas y a las de la lista de espera.
export function avisarClaseCancelada(sesionId: string, dias: number, enEspera: string[]) {
  return protegido("clase cancelada", async () => {
    const c = await clase(sesionId);
    if (!c) return;

    const { data: reservas } = await createAdminClient()
      .from("reservas")
      .select("user_id, clase_devuelta")
      .eq("sesion_id", sesionId)
      .eq("estado", "cancelada_clase");
    const devuelta = new Map((reservas ?? []).map((r) => [r.user_id as string, !!r.clase_devuelta]));
    const ids = [...new Set([...devuelta.keys(), ...enEspera])];

    for (const p of await personas(ids)) {
      await notificarApp(p.id, {
        tipo: "clase_cancelada",
        titulo: p.idioma === "en" ? "Class cancelled" : "Clase cancelada",
        cuerpo: `${info(c).nombre} · ${fechaHora(c.empieza_en, p.idioma)}${c.motivo_cancelacion ? ` · ${c.motivo_cancelacion}` : ""}`,
        enlace: "/clases/mis-reservas",
        ref: `${sesionId}:cancelada`,
      });
      if (!enviable(p.email)) continue;
      await enviarCorreo(
        correoClaseCancelada({
          para: p.email,
          idioma: p.idioma,
          nombrePersona: p.nombre ?? "",
          clase: info(c),
          motivo: c.motivo_cancelacion,
          devuelta: devuelta.get(p.id) ?? false,
          dias,
          enEspera: !devuelta.has(p.id),
          recuperaHasta: devuelta.has(p.id) ? await plazoRecuperar(p.id, sesionId) : null,
        }),
      );
    }
  });
}

export type TipoAviso = "bono_caduca" | "minimo_clase" | "prueba_recordatorio" | "prueba_despues" | "cumple" | "echamos_menos" | "bienvenida" | "recordatorio_clase" | "bono_agotado" | "aniversario" | "cuota_aviso" | "cuota_vence" | "cuota_pausa";

// Apunta que un aviso automático se va a enviar. Devuelve false si ya se envió antes.
export async function reclamar(tipo: TipoAviso, refId: string, userId: string): Promise<boolean> {
  const { error } = await createAdminClient().from("avisos_enviados").insert({ tipo, ref_id: refId, user_id: userId });
  return !error;
}

export async function soltar(tipo: TipoAviso, refId: string, userId: string) {
  await createAdminClient().from("avisos_enviados").delete().eq("tipo", tipo).eq("ref_id", refId).eq("user_id", userId);
}

export const HORA = 3600 * 1000;

// Clases de las próximas 24 h que no llegan al mínimo: aviso a Miriam. Lo lanza el cron.
export async function avisarMinimos(): Promise<number> {
  let enviados = 0;
  await protegido("mínimos", async () => {
    const admin = createAdminClient();
    const ahora = Date.now();
    const { data: sesiones } = await admin
      .from("sesiones_clase")
      .select("id, empieza_en, estado, motivo_cancelacion, minimo_personas, tipos_clase(*)")
      .eq("estado", "programada")
      .gt("empieza_en", new Date(ahora).toISOString())
      .lte("empieza_en", new Date(ahora + 24 * HORA).toISOString());
    const admins = await administradoras("admin_avisa_minimo");

    for (const c of (sesiones ?? []) as unknown as Clase[]) {
      const minimo = deClase(c as unknown as { minimo_personas: number | null }, c.tipos_clase as unknown as Record<string, unknown>).minimo_personas || 0;
      if (minimo <= 0) continue;
      const { count } = await admin
        .from("reservas")
        .select("id", { count: "exact", head: true })
        .eq("sesion_id", c.id)
        .eq("estado", "reservada");
      const apuntados = count ?? 0;
      if (apuntados >= minimo) continue;

      await notificarApp(admins.map((a) => a.id), {
        tipo: "admin_minimo",
        titulo: `Una clase no llega al mínimo: ${info(c).nombre}`,
        cuerpo: `${fechaHora(c.empieza_en, "es")} · ${apuntados} de ${minimo} personas`,
        enlace: "/admin/reservas",
        ref: c.id,
      });
      for (const a of admins.filter((x) => x.quiereCorreo)) {
        if (!(await reclamar("minimo_clase", c.id, a.id))) continue;
        const ok = await enviarCorreo(correoMinimoNoAlcanzado({ para: a.email, clase: info(c), apuntados, minimo }));
        if (ok) enviados++;
        else await soltar("minimo_clase", c.id, a.id);
      }
    }
  });
  return enviados;
}

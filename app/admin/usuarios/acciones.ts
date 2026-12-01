"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { invitar } from "@/lib/registro";
import { enviarCorreo } from "@/lib/email";
import { correoInvitacion, correoRecuperacion } from "@/lib/plantillas-email";
import { fijarInicioBono, inicioAltaValido } from "@/lib/altaBono";
import { claveDia, instanteMadrid, sumarDias } from "@/lib/fechas";
import { formaActiva, formasActivas } from "@/lib/formasPago";
import { crearUnidadesExtra, faltaPrepararUnidades } from "@/lib/unidadesPago";
import { CLAVES_SECCIONES } from "@/lib/seccionesAdmin";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailValido } from "@/lib/validaciones";
import { headers } from "next/headers";
import type { Estado } from "../acciones";

// Notas privadas de Miriam sobre una persona (nadie más las ve).
export async function guardarNota(_previo: Estado, formData: FormData): Promise<Estado> {
  await requireAdmin("usuarios");
  const userId = String(formData.get("userId") ?? "");
  const texto = String(formData.get("texto") ?? "").slice(0, 4000);

  const { error } = await createAdminClient()
    .from("notas_usuario")
    .upsert({ user_id: userId, texto, actualizado_en: new Date().toISOString() });
  if (error) return { error: "No se ha podido guardar la nota." };

  revalidatePath(`/admin/usuarios/${userId}`);
  return { mensaje: "Nota guardada." };
}

// Saca un enlace nuevo para que la persona elija su contraseña y entre (sirve para quien nunca ha entrado o no recuerda cómo).
// Intenta mandárselo por correo y devuelve también el enlace, para pasárselo por WhatsApp si el correo no llega.
export async function enviarEnlaceAcceso(userId: string): Promise<{ ok: boolean; error?: string; enlace?: string; enviado?: boolean; motivo?: string }> {
  await requireAdmin("usuarios");
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return { ok: false, error: "No se ha encontrado a la persona." };
  const admin = createAdminClient();
  const { data: persona } = await admin.from("profiles").select("email, rol, idioma, sin_correos").eq("id", userId).maybeSingle();
  if (!persona?.email) return { ok: false, error: "Esta persona no tiene correo guardado." };
  if (persona.rol === "archivado") return { ok: false, error: "Está archivada: recupérala primero para que pueda entrar." };

  const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email: persona.email });
  if (error || !data?.properties?.hashed_token) return { ok: false, error: "No se ha podido crear el enlace. Inténtalo de nuevo." };
  const ruta = `/auth/confirmar?token_hash=${data.properties.hashed_token}&type=recovery`;

  let enviado = false;
  let motivo: string | undefined;
  if (persona.sin_correos) motivo = "Tiene activado «No enviarle correos», así que no se le ha mandado nada.";
  else enviado = await enviarCorreo(correoRecuperacion({ para: persona.email, idioma: persona.idioma === "en" ? "en" : "es", ruta }));

  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const protocolo = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return { ok: true, enlace: `${protocolo}://${host}${ruta}`, enviado, motivo };
}

const SERVICIOS_VALIDOS = ["grupal", "individual", "online", "taller"];

// Fecha de inicio de un bono que la alumna ya tenía empezado (pasada o de hoy, y no de hace más de dos años).
function inicioValido(fecha: string): boolean {
  const d = instanteMadrid(fecha, "00:00");
  if (!d) return false;
  const ahora = Date.now();
  return d.getTime() <= ahora && d.getTime() >= ahora - 730 * 86_400_000;
}

// Cambia la fecha en que empezó un bono que ya existe.
export async function cambiarInicioBono(_previo: Estado, formData: FormData): Promise<Estado> {
  await requireAdmin("usuarios");
  const bonoId = String(formData.get("bonoId") ?? "");
  const userId = String(formData.get("userId") ?? "");
  const fecha = String(formData.get("inicio") ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(bonoId) || !inicioValido(fecha)) return { error: "La fecha de inicio no es válida (no puede ser futura)." };
  await fijarInicioBono(createAdminClient(), bonoId, fecha);
  revalidatePath(`/admin/usuarios/${userId}`);
  return { mensaje: "Fecha de inicio cambiada. La caducidad se ha recalculado." };
}

// Registra una clase que la alumna YA hizo (fecha pasada): descuenta una clase de su bono y queda como «asistió».
export async function registrarClaseHecha(_previo: Estado, formData: FormData): Promise<Estado> {
  const { user } = await requireAdmin("usuarios");
  const userId = String(formData.get("userId") ?? "");
  const tipo = String(formData.get("tipo") ?? "");
  const fecha = String(formData.get("fecha") ?? "").trim();
  const hora = String(formData.get("hora") ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(userId) || !/^[0-9a-f-]{36}$/i.test(tipo)) return { error: "Elige el tipo de clase." };
  const empieza = instanteMadrid(fecha, hora);
  if (!empieza) return { error: "Escribe el día y la hora de la clase." };
  if (empieza.getTime() > Date.now()) return { error: "La clase tiene que ser de una fecha pasada. Para las próximas usa Reservar." };

  const { error } = await createAdminClient().rpc("registrar_clase_hecha", { p_user: userId, p_tipo: tipo, p_empieza: empieza.toISOString(), p_admin: user.id });
  if (error) return { error: error.message };

  revalidatePath(`/admin/usuarios/${userId}`);
  revalidatePath("/admin/reservas");
  return { mensaje: "Clase registrada. Se ha descontado una clase de su bono y no se le ha avisado." };
}

const NOMBRE_SERVICIO: Record<string, string> = { grupal: "Clases grupales", individual: "Entrenamiento individual", online: "Entrenamiento online", taller: "Talleres" };

// Un servicio del alta tal como llega del formulario, y ya comprobado.
type FilaAlta = { servicio: string; tarifa: string; inicio: string; fin: string; pagado: boolean; fecha: string; hora: string; metodo: string; descuento: string; cantidad: number };
type FilaPreparada = FilaAlta & { nombre: string; desde: Date | null; instantePago: Date; hastaFin: Date | null; precioTotal: number | null };

// Crea a una persona nueva desde «+» en Usuarios.
// Invitada: se le manda un correo con el enlace para crear su cuenta.
// Alumna: se crea su cuenta con sus servicios y, si se elige, su bono (con el pago hecho o pendiente);
// se le manda el correo para elegir contraseña y también se devuelve el enlace (por si prefieres WhatsApp).
export async function crearUsuario(_previo: Estado, formData: FormData): Promise<Estado> {
  const { user } = await requireAdmin("usuarios");

  const correo = String(formData.get("correo") ?? "").trim().toLowerCase();
  const tipo = String(formData.get("tipo") ?? "");
  const idioma = String(formData.get("idioma") ?? "es") === "en" ? "en" : "es";
  if (!emailValido(correo)) return { error: "El correo no es válido." };
  if (tipo !== "invitado" && tipo !== "alumno") return { error: "Elige si es invitado/a o alumno/a." };

  const admin = createAdminClient();
  const { data: existente } = await admin.from("profiles").select("id").ilike("email", correo).maybeSingle();
  if (existente) return { error: "Ese correo ya tiene cuenta. Búscalo en la lista." };

  if (tipo === "invitado") {
    const prueba = String(formData.get("prueba") ?? "normal");
    if (prueba === "normal") {
      // Se crea su cuenta ahora (así funciona aunque el registro esté cerrado y aparece enseguida en Usuarios).
      const { data: nuevo, error: falloNuevo } = await invitar(correo);
      if (falloNuevo || !nuevo.user) return { error: "No se ha podido crear la cuenta. Inténtalo de nuevo." };
      await admin.from("profiles").update({ idioma }).eq("id", nuevo.user.id);
      const rutaNormal = `/auth/confirmar?token_hash=${nuevo.properties.hashed_token}&type=invite`;
      const enviadoNormal = await enviarCorreo(correoInvitacion({ para: correo, alumno: false, ruta: rutaNormal, idioma }));
      revalidatePath("/admin");
      revalidatePath("/admin/usuarios");
      const hn = await headers();
      const hostNormal = hn.get("host") ?? "localhost:3000";
      const protocoloNormal = hn.get("x-forwarded-proto") ?? (hostNormal.startsWith("localhost") ? "http" : "https");
      return {
        mensaje: `Invitado/a creado/a (${correo}). ${enviadoNormal ? "Le hemos enviado el correo para crear su contraseña. Si prefieres, también puedes mandarle este enlace por WhatsApp (no lo abras tú):" : "No se pudo enviar el correo: mándale este enlace por WhatsApp (no lo abras tú):"}`,
        enlace: `${protocoloNormal}://${hostNormal}${rutaNormal}`,
      };
    }

    // Prueba gratuita a medida: clases (presencial) o días de rutina (online), con sus fechas.
    if (!SERVICIOS_VALIDOS.includes(prueba)) return { error: "El tipo de prueba no es válido." };
    const clases = prueba === "online" ? 1 : Math.floor(Number(formData.get("pn")));
    if (!(clases >= 1 && clases <= 50)) return { error: "Escribe cuántas clases tiene la prueba (de 1 a 50)." };
    const dias = Math.floor(Number(formData.get("pd")));
    if (!(dias >= 1 && dias <= 365)) return { error: "Escribe cuántos días dura la prueba (de 1 a 365)." };
    const inicio = String(formData.get("pi") ?? "").trim();
    if (inicio && !inicioAltaValido(inicio)) return { error: "La fecha de inicio no es válida." };
    const fin = String(formData.get("pf") ?? "").trim();
    const hastaFin = fin ? instanteMadrid(fin, "23:59") : null;
    if (fin && !hastaFin) return { error: "La fecha de fin no es válida." };
    if (hastaFin && hastaFin.getTime() <= Date.now()) return { error: "La fecha de fin ya ha pasado: la prueba no se podría usar." };

    const { data: tipoPrueba } = await admin.from("tipos_bono").select("id").eq("nombre", `Prueba gratuita · ${prueba}`).maybeSingle();
    if (!tipoPrueba) return { error: "Todavía no están creadas las pruebas gratuitas en la base de datos: hay que ejecutar el archivo 062 en Supabase." };

    const { data: invitado, error: falloInvitar } = await invitar(correo);
    if (falloInvitar || !invitado.user) return { error: "No se ha podido crear la cuenta. Inténtalo de nuevo." };
    const userId = invitado.user.id;

    await admin.from("perfil_servicios").delete().eq("user_id", userId);
    await admin.from("perfil_servicios").insert({ user_id: userId, servicio: prueba });
    await admin.from("profiles").update({ idioma }).eq("id", userId);

    // La prueba es un bono gratuito (sin pago ni factura).
    const { data: bono, error: falloBono } = await admin
      .from("bonos")
      .insert({ user_id: userId, tipo_bono_id: tipoPrueba.id, servicio: prueba, clases_total: clases, clases_restantes: clases, validez_dias: dias, nota: "Prueba gratuita" })
      .select("id")
      .single();
    let avisoPrueba = "";
    if (falloBono || !bono) {
      avisoPrueba = " La cuenta está creada, pero la prueba no se pudo registrar: añádela desde su ficha.";
    } else {
      await admin.from("movimientos_bono").insert({ bono_id: bono.id, tipo: "alta", clases, nota: "Prueba gratuita", creado_por: user.id });
      await admin.rpc("refrescar_bonos", { p_user: userId });
      await fijarInicioBono(admin, bono.id as string, inicio || claveDia(new Date().toISOString()));
      if (hastaFin) await admin.from("bonos").update({ caduca_en: hastaFin.toISOString() }).eq("id", bono.id);
      avisoPrueba = prueba === "online" ? ` Prueba online de ${dias} ${dias === 1 ? "día" : "días"}.` : ` Prueba de ${clases} ${clases === 1 ? "clase" : "clases"}, para gastar en ${dias} ${dias === 1 ? "día" : "días"}.`;
    }

    const rutaPrueba = `/auth/confirmar?token_hash=${invitado.properties.hashed_token}&type=invite`;
    const enviadoPrueba = await enviarCorreo(correoInvitacion({ para: correo, alumno: false, ruta: rutaPrueba, idioma }));
    revalidatePath("/admin");
    revalidatePath("/admin/usuarios");
    const hh = await headers();
    const hostPrueba = hh.get("host") ?? "localhost:3000";
    const protocoloPrueba = hh.get("x-forwarded-proto") ?? (hostPrueba.startsWith("localhost") ? "http" : "https");
    return {
      mensaje: `Invitado/a creado/a (${correo}).${avisoPrueba} ${enviadoPrueba ? "Le hemos enviado el correo para crear su contraseña. Si prefieres, también puedes mandarle este enlace por WhatsApp:" : "No se pudo enviar el correo: mándale este enlace por WhatsApp:"}`,
      enlace: `${protocoloPrueba}://${hostPrueba}${rutaPrueba}`,
    };
  }

  // Alumna: uno o varios servicios (o ninguno), cada uno con su tarifa, sus fechas y su pago independiente.
  const nFilas = Math.min(SERVICIOS_VALIDOS.length, Math.max(0, Number(formData.get("filas") ?? 0) || 0));
  const filas: FilaAlta[] = [];
  for (let i = 0; i < nFilas; i++) {
    const g = (k: string) => String(formData.get(`s${i}_${k}`) ?? "").trim();
    if (!g("servicio")) continue;
    filas.push({ servicio: g("servicio"), tarifa: g("tarifa"), inicio: g("inicio"), fin: g("fin"), pagado: formData.get(`s${i}_pagado`) === "on", fecha: g("fecha"), hora: g("hora"), metodo: g("metodo"), descuento: g("descuento"), cantidad: Number(g("cantidad") || "1") });
  }
  if (filas.some((f) => !SERVICIOS_VALIDOS.includes(f.servicio))) return { error: "Uno de los servicios no es válido." };
  if (new Set(filas.map((f) => f.servicio)).size !== filas.length) return { error: "Cada servicio solo puede aparecer una vez." };
  if (filas.some((f) => !Number.isInteger(f.cantidad) || f.cantidad < 1 || f.cantidad > 10)) return { error: "La cantidad tiene que ser un número entero de 1 a 10." };
  // Varias unidades de una tarifa necesitan las columnas del SQL 107; se avisa antes de crear la cuenta.
  if (filas.some((f) => f.tarifa && f.cantidad > 1) && (await faltaPrepararUnidades(admin))) return { error: "Para cobrar varias unidades falta preparar la base de datos (archivo 107). De momento, deja la cantidad en 1." };
  const metodoPorDefecto = (await formasActivas())[0]?.clave ?? "";

  // Se comprueba todo antes de crear la cuenta.
  const preparadas: FilaPreparada[] = [];
  for (const f of filas) {
    const nombre = NOMBRE_SERVICIO[f.servicio];
    if (!f.tarifa) {
      preparadas.push({ ...f, nombre, desde: null, instantePago: new Date(), hastaFin: null, precioTotal: null });
      continue;
    }
    const { data: t } = await admin.from("tipos_bono").select("servicio, precio_centimos").eq("id", f.tarifa).eq("activo", true).maybeSingle();
    if (!t || t.servicio !== f.servicio) return { error: `La tarifa de ${nombre} no es válida.` };
    if (f.inicio && !inicioAltaValido(f.inicio)) return { error: `La fecha de inicio de ${nombre} no es válida.` };
    const desde = f.inicio ? instanteMadrid(f.inicio, "00:00") : new Date();

    let instantePago = new Date();
    if (f.pagado) {
      if (!(await formaActiva(f.metodo))) return { error: `Elige cómo paga ${nombre}.` };
      if (f.fecha) {
        const d = instanteMadrid(f.fecha, f.hora || "00:00");
        if (!d) return { error: `La fecha o la hora del pago de ${nombre} no son válidas.` };
        if (d.getTime() > Date.now() + 60_000) return { error: `La fecha y la hora del pago de ${nombre} no pueden ser futuras.` };
        instantePago = d;
      }
    }
    const hastaFin = f.fin ? instanteMadrid(f.fin, "23:59") : null;
    if (f.fin && !hastaFin) return { error: `La fecha de fin de ${nombre} no es válida.` };
    if (hastaFin && desde && hastaFin.getTime() <= desde.getTime()) return { error: `La fecha de fin de ${nombre} tiene que ser posterior a la de inicio.` };
    preparadas.push({ ...f, nombre, desde, instantePago, hastaFin, precioTotal: f.cantidad > 1 ? (t.precio_centimos as number) * f.cantidad : null });
  }

  const { data, error } = await invitar(correo);
  if (error || !data.user) return { error: "No se ha podido crear la cuenta. Inténtalo de nuevo." };

  const { error: falloRol } = await admin.from("profiles").update({ rol: "alumno", fue_alumno: true, idioma }).eq("id", data.user.id);
  if (falloRol) return { error: "La cuenta se creó, pero no se pudo asignar el tipo." };
  // Desde cuándo es alumno/a (opcional). Si falta el archivo 087 en Supabase, no se rompe el alta.
  const alumnoDesde = String(formData.get("alumno_desde") ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(alumnoDesde)) await admin.from("profiles").update({ alumno_desde: alumnoDesde }).eq("id", data.user.id);

  await admin.from("perfil_servicios").delete().eq("user_id", data.user.id);
  if (filas.length > 0) await admin.from("perfil_servicios").insert(filas.map((f) => ({ user_id: data.user!.id, servicio: f.servicio })));

  const avisos: string[] = [];
  for (const f of preparadas) {
    if (!f.tarifa) {
      avisos.push(`${f.nombre}: sin tarifa por ahora.`);
      continue;
    }
    const { data: bonoNuevo, error: falloBono } = await admin.rpc("crear_bono", {
      p_user: data.user.id,
      p_tipo: f.tarifa,
      p_metodo: f.pagado ? f.metodo : metodoPorDefecto,
      p_pagado: f.pagado,
      p_nota: "",
      p_admin: user.id,
      p_descuento: f.descuento || null,
      ...(f.precioTotal !== null ? { p_precio: f.precioTotal } : {}),
    });
    if (falloBono || !bonoNuevo) {
      avisos.push(`${f.nombre}: no se pudo registrar la tarifa, hazlo en Bonos y pagos.`);
      continue;
    }
    // Varias unidades: el pago anota cuántas son y se crean los bonos de más (quedan en cola detrás del primero).
    const avisoUnidades = f.cantidad > 1 ? await crearUnidadesExtra(admin, { userId: data.user.id, tipoId: f.tarifa, bonoId: bonoNuevo as string, cantidad: f.cantidad, adminId: user.id }) : "";
    if (f.inicio) await fijarInicioBono(admin, bonoNuevo as string, f.inicio, f.hastaFin);
    // La base de datos pone la fecha de ahora: se corrige con la elegida y se anota el mes al que corresponde.
    const periodo = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit" }).format(f.instantePago).slice(0, 7);
    await admin
      .from("pagos")
      .update(f.pagado ? { pagado_en: f.instantePago.toISOString(), periodo } : { periodo })
      .eq("bono_id", bonoNuevo as string);
    // Fecha de fin elegida (para alargar o acortar): se aplica a lo que ya está en marcha.
    if (f.hastaFin) {
      await admin
        .from("bonos")
        .update({ caduca_en: f.hastaFin.toISOString() })
        .eq("user_id", data.user.id)
        .eq("tipo_bono_id", f.tarifa)
        .eq("estado", "activo")
        .gte("creado_en", new Date(Date.now() - 60_000).toISOString());
    }
    const unidades = f.cantidad > 1 ? ` (${f.cantidad} unidades en un solo pago)` : "";
    avisos.push((f.pagado ? `${f.nombre}: tarifa registrada y cobrada${unidades}.` : `${f.nombre}: tarifa registrada${unidades}, ya puede reservar y el pago queda pendiente de cobrar.`) + avisoUnidades);
  }
  const avisoBono = avisos.length > 0 ? ` ${avisos.join(" ")}` : "";

  const ruta = `/auth/confirmar?token_hash=${data.properties.hashed_token}&type=invite`;
  const enviado = await enviarCorreo(correoInvitacion({ para: correo, alumno: true, ruta, idioma }));

  revalidatePath("/admin");
  revalidatePath("/admin/usuarios");
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const protocolo = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return {
    mensaje: `Alumno/a creada (${correo}).${avisoBono} ${enviado ? "Le hemos enviado el correo para elegir su contraseña. Si prefieres, también puedes mandarle este enlace por WhatsApp:" : "No se pudo enviar el correo: mándale este enlace por WhatsApp:"}`,
    enlace: `${protocolo}://${host}${ruta}`,
  };
}

// Los accesos de una persona. Cada opción se activa o desactiva por separado, con estas reglas:
//  · alumno/a, exalumno/a e invitado/a se excluyen entre sí; · una administradora puede ser también alumna y coach; · un invitado/a no puede ser administradora.
// Si es administradora, además, las secciones del panel que tiene excluidas.
export async function guardarAccesos(
  userId: string,
  datos: { alumno: boolean; exalumno: boolean; coach: boolean; invitado: boolean; admin: boolean; excluidos: string[] },
): Promise<{ ok: boolean; error?: string }> {
  const { user } = await requireAdmin("usuarios");
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return { ok: false, error: "Persona no válida." };
  if (datos.invitado && (datos.alumno || datos.exalumno || datos.admin)) return { ok: false, error: "Un/a invitado/a no puede ser a la vez alumno/a, exalumno/a ni administradora." };
  if (datos.alumno && datos.exalumno) return { ok: false, error: "Si es alumno/a ahora, no puede ser exalumno/a." };
  if (!datos.alumno && !datos.exalumno && !datos.invitado && !datos.admin && !datos.coach) return { ok: false, error: "Marca al menos una opción." };

  const admin = createAdminClient();
  const { data: persona } = await admin.from("profiles").select("rol, fue_alumno").eq("id", userId).maybeSingle();
  if (!persona) return { ok: false, error: "No se ha encontrado a esa persona." };
  if (persona.rol === "archivado") return { ok: false, error: "Está archivada: primero hay que recuperarla." };

  // El tipo de cuenta de base: administradora, alumno/a, invitado/a, exalumno/a o, si solo es coach, «coach».
  const rol = datos.admin ? "admin" : datos.alumno ? "alumno" : datos.invitado ? "invitado" : datos.exalumno ? "exalumno" : "coach";

  // Para no quedarte sin acceso por error: tu propia cuenta no puede dejar de ser administradora,
  // y tiene que quedar siempre al menos una administradora.
  if (persona.rol === "admin" && rol !== "admin") {
    if (userId === user.id) return { ok: false, error: "No puedes quitarte a ti misma el acceso de administradora." };
    const { count } = await admin.from("profiles").select("id", { count: "exact", head: true }).eq("rol", "admin");
    if ((count ?? 0) <= 1) return { ok: false, error: "Tiene que quedar al menos una administradora." };
  }

  const excluidos = rol === "admin" ? [...new Set(datos.excluidos.filter((c) => CLAVES_SECCIONES.includes(c)))] : [];
  if (userId === user.id && excluidos.length > 0) return { ok: false, error: "No puedes excluirte a ti misma secciones: te quedarías sin acceso a ellas." };

  const { error } = await admin
    .from("profiles")
    .update({
      rol,
      es_coach: !!datos.coach,
      tambien_alumno: rol === "admin" && datos.alumno,
      fue_alumno: !!persona.fue_alumno || datos.alumno || datos.exalumno,
      excluidos_admin: excluidos,
    })
    .eq("id", userId);
  if (error) return { ok: false, error: "No se ha podido guardar. ¿Está ejecutado el archivo 067 en Supabase?" };

  revalidatePath("/admin");
  revalidatePath("/admin/usuarios");
  revalidatePath(`/admin/usuarios/${userId}`);
  return { ok: true };
}

// Archiva a una persona: desaparece de las listas y no puede entrar, pero sus datos y pagos se conservan (y salen en Descargar datos).
export async function archivarUsuario(userId: string): Promise<{ ok: boolean; error?: string }> {
  const { user } = await requireAdmin("usuarios");
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return { ok: false, error: "Persona no válida." };
  if (userId === user.id) return { ok: false, error: "No puedes archivar tu propia cuenta." };

  const admin = createAdminClient();
  const { data: persona } = await admin.from("profiles").select("rol").eq("id", userId).maybeSingle();
  if (!persona) return { ok: false, error: "No se ha encontrado a esa persona." };
  if (persona.rol === "admin") return { ok: false, error: "No se puede archivar a una administradora." };
  if (persona.rol === "archivado") return { ok: true };

  // Sus reservas de clases que todavía no han empezado se quitan (sin devolver la clase) y sale de las listas de espera.
  const { data: futuras } = await admin
    .from("reservas")
    .select("id, sesiones_clase!inner(empieza_en)")
    .eq("user_id", userId)
    .eq("estado", "reservada")
    .gt("sesiones_clase.empieza_en", new Date().toISOString());
  for (const r of (futuras ?? []) as { id: string }[]) {
    await admin.rpc("cancelar_reserva", { p_user: userId, p_reserva: r.id, p_admin: user.id, p_devolver: false });
  }
  await admin.from("lista_espera").delete().eq("user_id", userId);

  const { error } = await admin.from("profiles").update({ rol: "archivado", rol_anterior: persona.rol, archivado_en: new Date().toISOString() }).eq("id", userId);
  if (error) return { ok: false, error: "No se ha podido archivar. ¿Está ejecutado el archivo 065 en Supabase?" };
  // Sin acceso: no puede iniciar sesión mientras esté archivada.
  await admin.auth.admin.updateUserById(userId, { ban_duration: "876000h" });

  revalidatePath("/admin");
  revalidatePath("/admin/usuarios");
  revalidatePath(`/admin/usuarios/${userId}`);
  return { ok: true };
}

// Recupera a una persona archivada: vuelve a su tipo de antes y puede volver a entrar.
export async function desarchivarUsuario(userId: string): Promise<{ ok: boolean; error?: string }> {
  await requireAdmin("usuarios");
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return { ok: false, error: "Persona no válida." };

  const admin = createAdminClient();
  const { data: persona } = await admin.from("profiles").select("rol, rol_anterior").eq("id", userId).maybeSingle();
  if (!persona || persona.rol !== "archivado") return { ok: false, error: "Esa persona no está archivada." };

  const { error } = await admin.from("profiles").update({ rol: persona.rol_anterior === "alumno" ? "alumno" : "invitado", rol_anterior: null, archivado_en: null }).eq("id", userId);
  if (error) return { ok: false, error: "No se ha podido recuperar." };
  await admin.auth.admin.updateUserById(userId, { ban_duration: "none" });

  revalidatePath("/admin");
  revalidatePath("/admin/usuarios");
  revalidatePath(`/admin/usuarios/${userId}`);
  return { ok: true };
}

// Borrado definitivo: solo para cuando la persona lo pide por ley (derecho de supresión) y siempre después de archivarla.
// Se borran su cuenta y sus datos; los pagos se conservan (la base de datos les guarda su nombre y DNI).
// Si «guardar» está marcado, antes de borrarla se anota en «Exalumnos e invitados antiguos» (correo, DNI y teléfono) para que no repita la clase de prueba.
export async function eliminarUsuario(userId: string, guardar = false): Promise<{ ok: boolean; error?: string }> {
  const { user } = await requireAdmin("usuarios");
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return { ok: false, error: "Persona no válida." };
  if (userId === user.id) return { ok: false, error: "No puedes eliminar tu propia cuenta." };

  const admin = createAdminClient();
  const { data: persona } = await admin.from("profiles").select("rol, foto_path").eq("id", userId).maybeSingle();
  if (!persona) return { ok: false, error: "No se ha encontrado a esa persona." };
  if (persona.rol === "admin") return { ok: false, error: "No se puede eliminar a una administradora." };
  if (persona.rol !== "archivado") return { ok: false, error: "Primero hay que archivar a la persona. El borrado definitivo es solo para peticiones legales." };

  if (guardar) {
    const { data: ficha } = await admin.from("profiles").select("nombre, apellidos, email, dni, telefono").eq("id", userId).maybeSingle();
    const [{ data: servs }, { data: bonosDe }, { data: pruebas }] = await Promise.all([
      admin.from("perfil_servicios").select("servicio").eq("user_id", userId),
      admin.from("bonos").select("servicio").eq("user_id", userId),
      admin.from("reservas").select("id").eq("user_id", userId).eq("es_prueba", true).limit(1),
    ]);
    const porServicio: Record<string, string> = { grupal: "exalumno_grupal", individual: "exalumno_individual", online: "exalumno_online", taller: "exalumno_taller" };
    const tipos = [...new Set([...(servs ?? []), ...(bonosDe ?? [])].map((s) => porServicio[s.servicio as string]).filter(Boolean))];
    if (tipos.length === 0) tipos.push((pruebas ?? []).length > 0 ? "invitado_probo" : "invitado_sin_probar");
    const correo = String(ficha?.email ?? "").toLowerCase();
    const yaEsta = correo ? (await admin.from("personas_registradas").select("id").ilike("correo", correo).limit(1)).data?.length : 0;
    if (ficha && !yaEsta) {
      await admin.from("personas_registradas").insert({
        nombre: [ficha.nombre, ficha.apellidos].filter(Boolean).join(" ") || null,
        correo: correo || null,
        dni: ficha.dni || null,
        telefono: ficha.telefono || null,
        origen: "manual",
        tipo: tipos[0],
        tipos,
        bloquea_prueba: !(tipos.length === 1 && tipos[0] === "invitado_sin_probar"),
        nota: "Guardada al eliminar su cuenta",
        creado_por: user.id,
      });
    }
  }

  if (persona.foto_path) await admin.storage.from("avatares").remove([persona.foto_path as string]);

  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) return { ok: false, error: "No se ha podido eliminar. Inténtalo de nuevo." };

  revalidatePath("/admin");
  revalidatePath("/admin/usuarios");
  revalidatePath("/admin/personas");
  return { ok: true };
}

// ---- Cambiar tarifa y fechas / quitar tarifa -------------------------------------------------
const UUID = /^[0-9a-f-]{36}$/i;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

function refrescarPantallas(userId: string) {
  revalidatePath(`/admin/usuarios/${userId}`);
  revalidatePath("/admin/usuarios");
  revalidatePath("/admin/bonos");
  revalidatePath("/admin/reservas");
}

// Cambia la tarifa y/o las fechas de un bono. Las clases ya usadas se respetan.
export async function cambiarTarifaYFechas(_previo: Estado, formData: FormData): Promise<Estado> {
  const { user } = await requireAdmin("usuarios");
  const userId = String(formData.get("userId") ?? "");
  const bonoId = String(formData.get("bonoId") ?? "");
  const tipo = String(formData.get("tipo") ?? "");
  const modo = String(formData.get("modo") ?? "ninguna"); // ninguna | inicio | fin | ambas
  const inicio = String(formData.get("inicio") ?? "").trim();
  const fin = String(formData.get("fin") ?? "").trim();
  const nota = String(formData.get("nota") ?? "").trim().slice(0, 200);
  if (!UUID.test(userId) || !UUID.test(bonoId)) return { error: "No se ha podido identificar el bono." };
  if (tipo && !UUID.test(tipo)) return { error: "La tarifa no es válida." };

  const admin = createAdminClient();
  const { data: bono } = await admin.from("bonos").select("id, user_id, tipo_bono_id, validez_dias").eq("id", bonoId).maybeSingle();
  if (!bono || bono.user_id !== userId) return { error: "No se ha encontrado ese bono." };

  let validez = bono.validez_dias as number;
  if (tipo && tipo !== bono.tipo_bono_id) {
    const { data: t } = await admin.from("tipos_bono").select("validez_dias").eq("id", tipo).maybeSingle();
    if (!t) return { error: "No se ha encontrado esa tarifa." };
    validez = t.validez_dias as number;
  }

  let desde: Date | null = null;
  let hasta: Date | null = null;
  if (modo === "inicio" || modo === "ambas") {
    if (!FECHA.test(inicio)) return { error: "Elige la fecha de inicio." };
    desde = instanteMadrid(inicio, "00:00");
  }
  if (modo === "fin" || modo === "ambas") {
    if (!FECHA.test(fin)) return { error: "Elige la fecha de fin." };
    hasta = instanteMadrid(fin, "00:00");
  }
  if (modo === "inicio" && desde) hasta = instanteMadrid(sumarDias(inicio, validez), "00:00");
  if (modo === "fin" && hasta) desde = instanteMadrid(sumarDias(fin, -validez), "00:00");
  if (modo !== "ninguna" && (!desde || !hasta)) return { error: "Las fechas no son válidas." };
  if (desde && hasta && hasta.getTime() <= desde.getTime()) return { error: "La fecha de fin tiene que ser posterior a la de inicio." };

  const { data: tarifaAntes } = await admin.from("tipos_bono").select("precio_centimos").eq("id", bono.tipo_bono_id).maybeSingle();

  const { error } = await admin.rpc("cambiar_bono", {
    p_bono: bonoId,
    p_tipo: tipo || null,
    p_desde: desde ? desde.toISOString() : null,
    p_hasta: hasta ? hasta.toISOString() : null,
    p_nota: nota,
    p_admin: user.id,
  });
  if (error) return { error: error.message };

  // En una tarifa combinada (dos bonos de la misma compra), las fechas se cambian también en el otro.
  if (modo !== "ninguna" && (!tipo || tipo === bono.tipo_bono_id)) {
    const { data: base } = await admin.from("bonos").select("creado_en").eq("id", bonoId).maybeSingle();
    const { data: hermanos } = base
      ? await admin.from("bonos").select("id").eq("user_id", userId).eq("tipo_bono_id", bono.tipo_bono_id).eq("creado_en", base.creado_en).neq("id", bonoId)
      : { data: [] };
    for (const h of hermanos ?? []) {
      await admin.rpc("cambiar_bono", { p_bono: h.id, p_tipo: null, p_desde: desde ? desde.toISOString() : null, p_hasta: hasta ? hasta.toISOString() : null, p_nota: nota, p_admin: user.id });
    }
  }

  // Si cambia la tarifa y la persona tiene un pago PENDIENTE de ese bono, su importe pasa al precio de la tarifa nueva
  // (con el mismo descuento, si lo tenía). Un pago ya cobrado nunca se toca, y un precio puesto a mano tampoco.
  let aviso = "";
  if (tipo && tipo !== bono.tipo_bono_id) {
    const { data: nueva } = await admin.from("tipos_bono").select("precio_centimos").eq("id", tipo).maybeSingle();
    const { data: pendientes } = await admin.from("pagos").select("id, importe_centimos, importe_original_centimos, descuento_id").eq("bono_id", bonoId).eq("estado", "pendiente");
    const euros = (c: number) => new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(c / 100);
    for (const p of pendientes ?? []) {
      if (!nueva || !tarifaAntes) break;
      const original = (p.importe_original_centimos as number | null) ?? (p.importe_centimos as number);
      if (original !== tarifaAntes.precio_centimos) {
        aviso += " Ojo: su pago pendiente tiene un precio puesto a mano, así que no lo he cambiado: revísalo en Pagos.";
        continue;
      }
      const precio = nueva.precio_centimos as number;
      let rebaja = 0;
      if (p.descuento_id) {
        const { data: d } = await admin.from("descuentos").select("tipo, valor").eq("id", p.descuento_id).maybeSingle();
        if (d) rebaja = d.tipo === "porcentaje" ? Math.round((precio * (d.valor as number)) / 100) : Math.min(d.valor as number, precio);
      }
      const { error: falloPago } = await admin
        .from("pagos")
        .update({ importe_original_centimos: precio, descuento_centimos: rebaja, importe_centimos: precio - rebaja })
        .eq("id", p.id)
        .eq("estado", "pendiente");
      aviso += falloPago
        ? " No se pudo actualizar su pago pendiente: cámbialo tú en Pagos."
        : ` Su pago pendiente pasa de ${euros(p.importe_centimos as number)} a ${euros(precio - rebaja)}.`;
    }
  }

  refrescarPantallas(userId);
  revalidatePath(`/admin/usuarios/${userId}/pagos`);
  revalidatePath("/admin/bonos");
  return { mensaje: `Cambios guardados.${aviso}` };
}

// Da una tarifa del catálogo, o clases / entrenamientos sueltos, SIN cobrar: no crea pago ni factura.
// Siempre es un bono aparte (salvo que se pida sumarlo a la tarifa actual, solo para clases sueltas).
export async function anadirSinCobrar(_previo: Estado, formData: FormData): Promise<Estado> {
  const { user } = await requireAdmin("usuarios");
  const userId = String(formData.get("userId") ?? "");
  const que = String(formData.get("que") ?? "");
  const nota = String(formData.get("nota") ?? "").trim().slice(0, 200);
  const inicio = String(formData.get("inicio") ?? "").trim();
  const termina = String(formData.get("termina") ?? "nunca");
  const sumar = formData.get("sumar") === "on";
  if (!UUID.test(userId)) return { error: "No se ha podido identificar a la persona." };
  if (que !== "tarifa" && que !== "clases") return { error: "Elige qué le das." };

  const admin = createAdminClient();
  const { data: persona } = await admin.from("profiles").select("rol, tambien_alumno").eq("id", userId).maybeSingle();
  if (!persona) return { error: "No se ha encontrado a la persona." };
  const puedeReservar = persona.rol === "alumno" || persona.rol === "invitado" || (persona.rol === "admin" && !!persona.tambien_alumno);
  if (!puedeReservar) return { error: "Para que pueda reservar tiene que ser alumno/a o invitado/a: cambia primero su tipo de cuenta en «Cambiar tipo de cuenta y servicios»." };

  // Qué bonos se crean (una tarifa combinada crea dos).
  type Item = { tipoId: string; servicio: string; clases: number; validez: number };
  const items: Item[] = [];
  let nombreTarifa = "";
  if (que === "tarifa") {
    const tarifaId = String(formData.get("tarifa") ?? "");
    if (!UUID.test(tarifaId)) return { error: "Elige una tarifa." };
    const { data: t } = await admin.from("tipos_bono").select("id, nombre, servicio, clases, validez_dias, servicio2, clases2, validez_dias2, activo").eq("id", tarifaId).maybeSingle();
    if (!t || !t.activo) return { error: "Esa tarifa no está disponible." };
    nombreTarifa = t.nombre as string;
    items.push({ tipoId: t.id as string, servicio: t.servicio as string, clases: t.clases as number, validez: t.validez_dias as number });
    if (t.servicio2) items.push({ tipoId: t.id as string, servicio: t.servicio2 as string, clases: (t.clases2 as number | null) ?? 1, validez: (t.validez_dias2 as number | null) ?? (t.validez_dias as number) });
  } else {
    const servicio = String(formData.get("servicio") ?? "");
    if (!SERVICIOS_VALIDOS.includes(servicio)) return { error: "Elige el servicio." };
    const clases = servicio === "online" ? 1 : Math.floor(Number(formData.get("clases")));
    if (!(clases >= 1 && clases <= 500)) return { error: "El número de clases va de 1 a 500." };
    const { data: t } = await admin.from("tipos_bono").select("id").eq("nombre", `Regalo · ${servicio}`).maybeSingle();
    if (!t) return { error: "Faltan los tipos de regalo en la base de datos (archivo 074)." };
    items.push({ tipoId: t.id as string, servicio, clases, validez: 1095 });
  }

  // Si se pide sumar a su tarifa actual (solo clases sueltas): se suman a ese bono y ya está.
  if (que === "clases" && sumar && items[0].servicio !== "online") {
    const { data: activo } = await admin.from("bonos").select("id").eq("user_id", userId).eq("servicio", items[0].servicio).eq("estado", "activo").maybeSingle();
    if (!activo) return { error: "No tiene una tarifa activa de ese servicio a la que sumarle las clases: desmarca «sumar» para crear un bono aparte." };
    const { error } = await admin.rpc("ajustar_bono", { p_bono: activo.id, p_clases: items[0].clases, p_dias: 0, p_nota: `Regalo${nota ? ": " + nota : ""}`, p_admin: user.id });
    if (error) return { error: error.message };
    refrescarPantallas(userId);
    return { mensaje: `Sumadas ${items[0].clases} ${items[0].clases === 1 ? "clase" : "clases"} a su tarifa actual.` };
  }

  // Fechas.
  const hoyDia = claveDia(new Date().toISOString());
  if (inicio && !inicioAltaValido(inicio)) return { error: "La fecha de inicio no es válida (como mucho 2 años atrás o 1 año adelante)." };
  const desdeDia = inicio || hoyDia;
  let hastaFin: Date | null = null;
  let nuncaCaduca = false;
  let validezDias = items[0].validez;
  if (termina === "dias") {
    const n = Math.floor(Number(formData.get("dias")));
    if (!(n >= 1 && n <= 3650)) return { error: "Los días van de 1 a 3650." };
    hastaFin = instanteMadrid(sumarDias(desdeDia, n - 1), "23:59");
    validezDias = Math.min(n, 1095);
  } else if (termina === "fecha") {
    const fin = String(formData.get("fin") ?? "").trim();
    const f = instanteMadrid(fin, "23:59");
    if (!f) return { error: "Elige la fecha de fin." };
    if (fin <= desdeDia) return { error: "La fecha de fin tiene que ser posterior a la de inicio." };
    hastaFin = f;
    validezDias = Math.min(Math.round((f.getTime() - (instanteMadrid(desdeDia, "00:00")?.getTime() ?? f.getTime())) / 86_400_000) + 1, 1095);
  } else if (termina === "nunca") {
    nuncaCaduca = true;
    validezDias = 1095;
  } else if (que !== "tarifa") {
    nuncaCaduca = true;
    validezDias = 1095;
  }

  // Se crean los bonos (sin ningún pago) y el historial.
  const etiqueta = que === "tarifa" ? "Tarifa sin cobro" : "Regalo";
  const { data: nuevos, error: falloInsert } = await admin
    .from("bonos")
    .insert(items.map((i) => ({ user_id: userId, tipo_bono_id: i.tipoId, servicio: i.servicio, clases_total: i.clases, clases_restantes: i.clases, validez_dias: que === "tarifa" && termina === "tarifa" ? i.validez : validezDias, nota: etiqueta, sin_caducidad: nuncaCaduca })))
    .select("id, servicio");
  if (falloInsert || !nuevos) return { error: "No se ha podido crear. Inténtalo de nuevo." };
  for (let n = 0; n < nuevos.length; n++) {
    await admin.from("movimientos_bono").insert({ bono_id: nuevos[n].id, tipo: "alta", clases: items[n].clases, nota: `${etiqueta}${nombreTarifa ? ": " + nombreTarifa : ""}${nota ? " · " + nota : ""}`, creado_por: user.id });
  }

  // Para poder reservar tiene que tener el servicio en su perfil.
  const { data: servs } = await admin.from("perfil_servicios").select("servicio").eq("user_id", userId);
  const ya = new Set((servs ?? []).map((s) => s.servicio as string));
  const faltan = [...new Set(items.map((i) => i.servicio))].filter((s) => !ya.has(s));
  if (faltan.length > 0) await admin.from("perfil_servicios").insert(faltan.map((servicio) => ({ user_id: userId, servicio })));

  // Se activan los que puedan (si ya tiene uno activo de ese servicio, el nuevo espera su turno).
  await admin.rpc("refrescar_bonos", { p_user: userId });
  const { data: despues } = await admin.from("bonos").select("id, estado, activo_desde, caduca_en").in("id", nuevos.map((n) => n.id));
  const activados = (despues ?? []).filter((b) => b.estado === "activo");
  const enCola = (despues ?? []).filter((b) => b.estado === "en_cola");
  // Con fecha de inicio en el futuro, el bono espera y se activa solo ese día (aunque la persona no tenga otra tarifa).
  const futuro = desdeDia > hoyDia;
  if (activados.length > 0 || (futuro && enCola.length > 0)) {
    const base = activados.length > 0 ? activados : enCola;
    await fijarInicioBono(admin, base[0].id as string, desdeDia, que === "tarifa" && termina === "tarifa" ? null : hastaFin);
    if (nuncaCaduca) await admin.from("bonos").update({ caduca_en: null }).in("id", base.map((b) => b.id));
  }
  const { data: finales } = await admin.from("bonos").select("estado").in("id", nuevos.map((n) => n.id));
  const yaActivo = (finales ?? []).some((b) => b.estado === "activo");

  let mensaje = `${que === "tarifa" ? `Tarifa «${nombreTarifa}» añadida` : "Clases añadidas"} sin cobrar.`;
  if (futuro) mensaje += ` Empezará el ${desdeDia.slice(8, 10)}/${desdeDia.slice(5, 7)}/${desdeDia.slice(0, 4)}.`;
  else if (yaActivo) mensaje += " Ya puede usarlo.";
  else if (enCola.length > 0) mensaje += " Ya tenía una tarifa activa de ese servicio, así que empezará cuando termine la actual.";
  refrescarPantallas(userId);
  revalidatePath(`/admin/usuarios/${userId}/pagos`);
  return { mensaje };
}

// Quita una tarifa: el bono, lo que se hace con su pago y con sus clases reservadas, y si se quita el servicio.
export async function quitarTarifa(_previo: Estado, formData: FormData): Promise<Estado> {
  const { user } = await requireAdmin("usuarios");
  const userId = String(formData.get("userId") ?? "");
  const bonoId = String(formData.get("bonoId") ?? "");
  const modo = String(formData.get("modo") ?? "ya"); // ya | al_caducar
  const pago = String(formData.get("pago") ?? "dejar"); // dejar | anular
  const reservas = String(formData.get("reservas") ?? "cancelar"); // cancelar | dejar
  const servicio = String(formData.get("servicio") ?? "dejar"); // dejar | quitar
  const nota = String(formData.get("nota") ?? "").trim().slice(0, 200);
  if (!UUID.test(userId) || !UUID.test(bonoId)) return { error: "No se ha podido identificar el bono." };

  const admin = createAdminClient();
  const { data: bono } = await admin.from("bonos").select("id, user_id, servicio, estado").eq("id", bonoId).maybeSingle();
  if (!bono || bono.user_id !== userId) return { error: "No se ha encontrado ese bono." };

  const ya = modo !== "al_caducar";
  const { error } = await admin.rpc("quitar_tarifa", {
    p_bono: bonoId,
    p_ya: ya,
    p_anular_pago: ya && pago === "anular",
    p_nota: nota,
    p_admin: user.id,
  });
  if (error) return { error: error.message };

  // Sus clases reservadas desde hoy con este bono (sin devolver la clase).
  let canceladas = 0;
  if (ya && reservas === "cancelar") {
    const { data: futuras } = await admin
      .from("reservas")
      .select("id, sesiones_clase!inner(empieza_en)")
      .eq("user_id", userId)
      .eq("bono_id", bonoId)
      .eq("estado", "reservada")
      .gt("sesiones_clase.empieza_en", new Date().toISOString());
    for (const r of (futuras ?? []) as { id: string }[]) {
      const { error: fallo } = await admin.rpc("cancelar_reserva", { p_user: userId, p_reserva: r.id, p_admin: user.id, p_devolver: false });
      if (!fallo) canceladas++;
    }
  }

  // Quitar el servicio solo si ya no le queda ningún bono de ese servicio.
  let servicioQuitado = false;
  if (servicio === "quitar") {
    const { count } = await admin
      .from("bonos")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("servicio", bono.servicio)
      .in("estado", ["activo", "en_cola"]);
    if ((count ?? 0) === 0) {
      await admin.from("perfil_servicios").delete().eq("user_id", userId).eq("servicio", bono.servicio);
      servicioQuitado = true;
    }
  }

  refrescarPantallas(userId);
  const partes = [ya ? "Tarifa quitada." : "No se renovará: seguirá hasta que caduque."];
  if (canceladas > 0) partes.push(`Se han cancelado ${canceladas} ${canceladas === 1 ? "clase reservada" : "clases reservadas"}.`);
  if (servicio === "quitar") partes.push(servicioQuitado ? "Se le ha quitado el servicio." : "El servicio se mantiene porque aún tiene otra tarifa de ese tipo.");
  return { mensaje: partes.join(" ") };
}

// «No enviarle correos»: la app deja de mandarle cualquier correo a esa persona.
export async function cambiarSinCorreos(userId: string, valor: boolean): Promise<Estado> {
  await requireAdmin("usuarios");
  if (!UUID.test(userId)) return { error: "No se ha podido identificar a la persona." };
  const { error } = await createAdminClient().from("profiles").update({ sin_correos: valor }).eq("id", userId);
  if (error) return { error: "No se ha podido guardar." };
  revalidatePath(`/admin/usuarios/${userId}`);
  return { mensaje: valor ? "A partir de ahora no se le envía ningún correo." : "Vuelve a recibir los correos." };
}

// Un aviso por correo de una persona (confirmaciones, recordatorios, tarifa, mensajes, cumpleaños).
const AVISOS = ["avisos_reserva", "avisos_recordatorio", "avisos_bono", "avisos_novedades", "avisar_cumple", "avisos_cancelacion", "avisos_bono_clases", "avisos_inactividad", "avisos_cumpleanos"];
export async function cambiarAvisoPersona(userId: string, clave: string, valor: boolean): Promise<Estado> {
  await requireAdmin("usuarios");
  if (!UUID.test(userId) || !AVISOS.includes(clave)) return { error: "No se ha podido identificar a la persona." };
  const { error } = await createAdminClient().from("profiles").update({ [clave]: valor }).eq("id", userId);
  if (error) return { error: "No se ha podido guardar." };
  revalidatePath(`/admin/usuarios/${userId}`);
  return { mensaje: "Guardado." };
}

// Alargar cortesía: se elige hasta qué día y se calculan los días. También reabre una tarifa que acaba de caducar.
export async function alargarCortesia(_previo: Estado, formData: FormData): Promise<Estado> {
  const { user } = await requireAdmin("usuarios");
  const userId = String(formData.get("userId") ?? "");
  const bonoId = String(formData.get("bonoId") ?? "");
  const hasta = String(formData.get("hasta") ?? "").trim();
  const nota = String(formData.get("nota") ?? "").trim().slice(0, 200) || "Cortesía";
  if (!UUID.test(userId) || !UUID.test(bonoId)) return { error: "No se ha podido identificar el bono." };
  const objetivo = instanteMadrid(hasta, "23:59");
  if (!objetivo) return { error: "Elige hasta qué día quieres alargarla." };

  const admin = createAdminClient();
  const { data: bono } = await admin.from("bonos").select("id, user_id, caduca_en, estado").eq("id", bonoId).maybeSingle();
  if (!bono || bono.user_id !== userId) return { error: "No se ha encontrado ese bono." };
  if (!bono.caduca_en) return { error: "Este bono todavía no tiene fecha de caducidad." };

  const dias = Math.floor((objetivo.getTime() - new Date(bono.caduca_en as string).getTime()) / 86_400_000);
  if (dias < 1) return { error: "Elige un día posterior a la fecha de caducidad actual." };
  if (dias > 365) return { error: "No se puede alargar más de un año." };

  const { error } = await admin.rpc("ajustar_bono", { p_bono: bonoId, p_clases: 0, p_dias: dias, p_nota: nota, p_admin: user.id });
  if (error) return { error: error.message };

  refrescarPantallas(userId);
  return { mensaje: `Alargada ${dias} ${dias === 1 ? "día" : "días"}.` };
}

// La administradora rellena o corrige los datos de una persona (por si no los ha puesto ella, o para tenerlos bien en la base de datos).
export async function guardarDatosPersona(_previo: Estado, formData: FormData): Promise<Estado> {
  await requireAdmin("usuarios");
  const userId = String(formData.get("userId") ?? "");
  if (!UUID.test(userId)) return { error: "No se ha podido identificar a la persona." };
  const texto = (k: string, max: number) => String(formData.get(k) ?? "").trim().slice(0, max);
  const fecha = (k: string) => {
    const v = String(formData.get(k) ?? "").trim();
    if (!v) return null;
    return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`)) ? v : undefined;
  };
  const nacimiento = fecha("fecha_nacimiento");
  const desde = fecha("alumno_desde");
  if (nacimiento === undefined) return { error: "La fecha de nacimiento no es válida." };
  if (desde === undefined) return { error: "La fecha de «alumno/a desde» no es válida." };
  if (nacimiento && nacimiento > claveDia(new Date().toISOString())) return { error: "La fecha de nacimiento no puede ser futura." };
  const sexo = texto("sexo", 10);
  if (sexo && !["mujer", "hombre", "otro"].includes(sexo)) return { error: "El sexo no es válido." };
  const idioma = texto("idioma", 2) === "en" ? "en" : "es";

  const admin = createAdminClient();
  const { error } = await admin
    .from("profiles")
    .update({
      nombre: texto("nombre", 80) || null,
      apellidos: texto("apellidos", 120) || null,
      telefono: texto("telefono", 30) || null,
      dni: texto("dni", 20) || null,
      fecha_nacimiento: nacimiento,
      sexo: sexo || null,
      contacto_emergencia_nombre: texto("em_nombre", 80) || null,
      contacto_emergencia_telefono: texto("em_telefono", 30) || null,
      idioma,
    })
    .eq("id", userId);
  if (error) return { error: error.message.includes("dni") ? "Ese DNI ya lo tiene otra persona." : "No se ha podido guardar." };

  // «Alumno/a desde» va aparte: si todavía no está el archivo 087 en Supabase, avisa en vez de romper todo lo demás.
  const { error: falloDesde } = await admin.from("profiles").update({ alumno_desde: desde }).eq("id", userId);
  if (falloDesde) return { error: "Los datos se han guardado, pero «alumno/a desde» no: falta ejecutar el archivo 087 en Supabase." };

  refrescarPantallas(userId);
  return { mensaje: "Datos guardados." };
}

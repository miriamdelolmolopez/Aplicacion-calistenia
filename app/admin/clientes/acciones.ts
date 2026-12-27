"use server";

import { stripe } from "@/lib/stripe";
import { cobroEspecial } from "@/lib/cobros";
import { ganarLead } from "@/lib/ofertas";
import { requireLeads } from "../leads/acceso";
import { instanteMadrid } from "@/lib/fechas";
import { porVenir } from "@/lib/porVenir";
import { anotar, nombreDe } from "@/lib/historial";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { alOcurrir } from "@/lib/reglas";
import { revalidatePath } from "next/cache";
import { invitar } from "@/lib/registro";
import { enviarCorreo } from "@/lib/email";
import { correoInvitacion } from "@/lib/plantillas-email";
import { ponerDiasFijos } from "@/lib/fijas";
import { admin, exigirCliente, exigirDuenoDe, exigirNoEquipo } from "@/lib/yo";
import { entero, texto, uuid, volver } from "@/lib/volver";
import { aCentimos } from "@/lib/formato";
import { descongelar } from "@/lib/congelados";
import { plazaLibre } from "@/lib/reglas-clase";
import { avisarCancelacionAlumno } from "@/lib/avisos";
import { leerDatos } from "../../datos/Campos";

const ruta = (f: FormData, v: string) => `/admin/clientes/${uuid(f, "persona")}?v=${v}`;
const METODOS = ["efectivo", "bizum", "transferencia", "tarjeta"];
const metodo = (f: FormData) => (METODOS.includes(texto(f, "metodo")) ? texto(f, "metodo") : "efectivo");
// Para tocar la ficha hace falta «Clientes: edición completa» y que sea un cliente que te toque.
async function puerta(f: FormData) {
  const q = await admin("Clientes", "editar");
  if (f.has("persona")) await exigirCliente(q, uuid(f, "persona"));
  return q;
}
// Cobros: hace falta «Pagos: edición completa».
async function caja(f: FormData) {
  const q = await admin("Pagos", "editar");
  if (f.has("persona")) await exigirCliente(q, uuid(f, "persona"));
  return q;
}
const fallo = (e: { message: string } | null, ok: string) => (e ? e.message : ok);

export async function guardarDatos(f: FormData) {
  const { db } = await puerta(f);
  const { error } = await db.from("profiles").update(leerDatos(f)).eq("id", uuid(f, "persona"));
  await anotar("Cambió los datos", { persona: uuid(f, "persona"), si: !error });
  volver(ruta(f, "inicio"), fallo(error, "Guardado"));
}

// Cambia el correo con el que la persona entra.
export async function cambiarCorreo(f: FormData) {
  const q = await puerta(f);
  const { db } = q;
  const id = uuid(f, "persona");
  await exigirNoEquipo(q, id);
  const correo = texto(f, "correo", 120).toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(correo)) volver(ruta(f, "inicio"), "Revisa el correo");
  const { data: otro } = await db.from("profiles").select("id").ilike("email", correo).neq("id", id).limit(1);
  if (otro?.length) volver(ruta(f, "inicio"), "Ese correo ya lo usa otra persona");
  const { data: antes } = await db.from("profiles").select("email").eq("id", id).maybeSingle();
  const { error } = await db.auth.admin.updateUserById(id, { email: correo, email_confirm: true });
  if (!error) await db.from("profiles").update({ email: correo }).eq("id", id);
  // Si es del equipo, su ficha de equipo va por el correo: se cambia también.
  if (!error && antes?.email) await db.from("equipo_miembros").update({ email: correo }).eq("email", String(antes.email).toLowerCase());
  await anotar("Cambió el correo", { persona: id, si: !error });
  volver(ruta(f, "inicio"), error ? "No se ha podido cambiar el correo" : "Correo cambiado");
}

export async function ponerNota(f: FormData) {
  const { db } = await puerta(f);
  const t = texto(f, "texto", 2000);
  if (t) await db.from("notas_cliente").insert({ user_id: uuid(f, "persona"), titulo: texto(f, "titulo", 80), texto: t });
  await anotar("Añadió una nota", { persona: uuid(f, "persona"), si: !!t });
  volver(ruta(f, "inicio"), t ? "Nota guardada" : "La nota está vacía");
}

export async function borrarNota(f: FormData) {
  const { db } = await puerta(f);
  await db.from("notas_cliente").delete().eq("id", uuid(f, "id")).eq("user_id", uuid(f, "persona"));
  await anotar("Borró una nota", { persona: uuid(f, "persona") });
  volver(ruta(f, "inicio"), "Nota borrada");
}

export async function quitarReserva(f: FormData) {
  const q = await puerta(f);
  const persona = uuid(f, "persona");
  const { data: r } = await q.db.from("reservas").select("id, sesion_id").eq("id", uuid(f, "id")).eq("user_id", persona).maybeSingle();
  if (!r) volver(ruta(f, "reservas"), "No se ha encontrado");
  const devolver = f.get("devolver") !== "no";
  const { error } = await q.db.rpc("cancelar_reserva", { p_user: persona, p_reserva: r.id, p_admin: q.id, p_devolver: devolver });
  if (!error) {
    await q.db.from("reservas").update({ quitada_por: q.id }).eq("id", r.id);
    await avisarCancelacionAlumno(persona, r.sesion_id, devolver);
    await plazaLibre(r.sesion_id);
  }
  await anotar("Canceló una reserva", { persona, detalle: devolver ? "crédito devuelto" : "sin devolver el crédito", si: !error });
  volver(ruta(f, "reservas"), fallo(error, devolver ? "Cancelada y crédito devuelto" : "Cancelada sin devolver el crédito"));
}

const diaDe = (f: FormData, k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(texto(f, k)) ? texto(f, k) : null);

// Pone a una persona el servicio elegido en el formulario, con sus fechas y su pago.
async function ponerTarifa(f: FormData, persona: string) {
  const q = await puerta(f);
  const { data: tipo } = await q.db.from("tipos_bono").select("precio_centimos").eq("id", uuid(f, "tipo")).single();
  const precio = texto(f, "precio") ? aCentimos(texto(f, "precio")) : tipo!.precio_centimos;
  if (!Number.isFinite(precio) || precio < 0) return { message: "El importe no es válido" };
  const { error } = await q.db.rpc("alta_tarifa", { p_user: persona, p_tipo: uuid(f, "tipo"), p_desde: diaDe(f, "desde"), p_hasta: diaDe(f, "hasta"), p_pagado: texto(f, "pagado") !== "no", p_pagado_en: diaDe(f, "pagado_en"), p_metodo: metodo(f), p_precio: precio, p_admin: q.id, p_descuento: texto(f, "descuento") ? uuid(f, "descuento") : null });
  // Días fijos elegidos (solo en tarifas de plaza fija).
  const fijas = f.getAll("fija").map(String);
  if (!error && fijas.length) await ponerDiasFijos(persona, fijas);
  return error;
}

// Stripe o suscripción van por su camino; el resto, como siempre.
async function ponerCobro(f: FormData, persona: string, admin: string) {
  const especial = await cobroEspecial(f, persona, admin);
  if (!especial) return { error: await ponerTarifa(f, persona), mensaje: "" };
  const fijas = f.getAll("fija").map(String);
  if (!especial.error && f.get("metodo") !== "stripe" && fijas.length) await ponerDiasFijos(persona, fijas);
  return { error: especial.error ? { message: especial.error } : null, mensaje: especial.mensaje ?? "" };
}

export async function nuevoPago(f: FormData) {
  const q = await caja(f);
  const { error, mensaje } = await ponerCobro(f, uuid(f, "persona"), q.id);
  const quien = uuid(f, "persona");
  if (!error) await q.db.rpc("reservar_fijas"); // si es fijo/a, se apunta ya a las clases publicadas
  if (!error && texto(f, "metodo") !== "stripe" && texto(f, "pagado") !== "no") after(() => alOcurrir(quien, "pago"));
  await anotar("Añadió una tarifa y su pago", { persona: uuid(f, "persona"), detalle: await nombreDe("tipos_bono", uuid(f, "tipo")), si: !error });
  volver(ruta(f, "pagos"), fallo(error, mensaje || (texto(f, "pagado") === "no" ? "Añadido como pendiente" : "Pago añadido")));
}

async function regalar(f: FormData, persona: string) {
  const q = await puerta(f);
  const que = texto(f, "que");
  const servicios: [string, number][] = [];
  if (que !== "reservas") servicios.push(["online", 1]);
  if (que !== "online") servicios.push([texto(f, "servicio") === "individual" ? "individual" : "grupal", entero(f, "creditos", 1, 100) ?? 1]);
  for (const [servicio, clases] of servicios) {
    const { error } = await q.db.rpc("dar_regalo", { p_user: persona, p_servicio: servicio, p_desde: diaDe(f, "desde"), p_hasta: diaDe(f, "hasta"), p_clases: clases, p_admin: q.id });
    if (error) return error;
  }
  return null;
}

// Alta: solo el correo y lo que va a tener. Sus datos los rellena la propia persona al entrar.
export async function alta(f: FormData) {
  const q = await puerta(f);
  const { db } = q;
  const correo = texto(f, "correo", 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) volver("/admin/clientes", "El correo no es válido");
  const alumno = texto(f, "clase") !== "invitado";
  const { data: antes } = await db.from("personas_anteriores").select("baja_en, hizo_prueba").ilike("email", correo).maybeSingle();
  const { data: ya } = await db.from("profiles").select("id, rol").eq("email", correo).maybeSingle();
  if (ya && !q.esAdmin) {
    await exigirCliente(q, ya.id as string);
    await exigirNoEquipo(q, ya.id as string);
  }
  if (ya && ya.rol !== "archivado") volver(`/admin/clientes/${ya.id}`, "Ya existe esa persona");
  let id = ya?.id as string | undefined;
  let hash = "";
  let tipoEnlace = "invite";
  if (id) {
    // Alguien que se borró y vuelve.
    await db.auth.admin.updateUserById(id, { ban_duration: "none" });
    const { data } = await db.auth.admin.generateLink({ type: "recovery", email: correo });
    hash = data.properties?.hashed_token ?? "";
    tipoEnlace = "recovery";
  } else {
    const { data, error } = await invitar(correo);
    if (error || !data.user) volver("/admin/clientes", "No se ha podido dar de alta");
    id = data.user.id;
    hash = data.properties.hashed_token;
  }
  await db.from("profiles").update({ rol: alumno ? "alumno" : "invitado", archivado_en: null }).eq("id", id);
  // Quien solo lleva sus clientes se queda asignado a la persona que da de alta.
  if (q.equipo?.soloSusClientes) {
    await db.from("equipo_miembros").update({ clientes: [...new Set([...q.equipo.clientes, id])] }).eq("id", q.equipo.miembroId);
    q.equipo.clientes.add(id);
  }
  if (texto(f, "ubicacion_id")) await db.from("cliente_centros").upsert({ user_id: id, centros: [uuid(f, "ubicacion_id")] }, { onConflict: "user_id" });
  const puesto = alumno ? await ponerCobro(f, id, q.id) : { error: await regalar(f, id), mensaje: "" };
  const error = puesto.error;
  // Viene de «Convertir en cliente»: se copian sus datos y el lead queda ganado.
  if (f.has("lead_id")) {
    const { duenoId, user } = await requireLeads();
    const { data: lead } = await db.from("leads").select("id, nombre, apellidos, telefono, idioma").eq("id", uuid(f, "lead_id")).eq("entrenador_id", duenoId).maybeSingle();
    if (lead) {
      if (!ya) await db.from("profiles").update({ nombre: lead.nombre, apellidos: lead.apellidos, telefono: lead.telefono || null, idioma: lead.idioma === "en" ? "en" : "es" }).eq("id", id);
      await ganarLead(lead.id as string, duenoId, id, "Convertido en cliente", user.email ?? "");
    }
  }
  const enviado = await enviarCorreo(correoInvitacion({ para: correo, alumno, ruta: `/auth/confirmar?token_hash=${hash}&type=${tipoEnlace}` }));
  revalidatePath("/", "layout");
  const aviso = antes ? ` Ya estuvo antes${antes.hizo_prueba ? " y ya hizo la clase de prueba" : ""}.` : "";
  await anotar("Dio de alta", { persona: id });
  redirect(`/admin/clientes/${id}?v=${error ? "pagos" : "inicio"}&m=${encodeURIComponent((error ? "Creado, pero falta el servicio: " + error.message : enviado ? `Dado/a de alta. Correo enviado. ${puesto.mensaje}`.trim() : "Dado/a de alta. El correo no ha salido: crea el enlace en Ajustes.") + aviso)}`);
}

export async function editarBono(f: FormData) {
  const q = await puerta(f);
  await exigirDuenoDe(q, "bonos", uuid(f, "id"));
  const id = uuid(f, "id");
  const { data: antes } = await q.db.from("bonos").select("tipo_bono_id").eq("id", id).single();
  // En pantalla se cuentan también las reservadas que aún no han llegado; en la base de datos ya están descontadas.
  const futuras = await porVenir([id]);
  const clases = entero(f, "clases", 0, 500);
  const { error } = await q.db.rpc("editar_bono", { p_bono: id, p_tipo: uuid(f, "tipo"), p_desde: diaDe(f, "desde"), p_hasta: diaDe(f, "hasta"), p_clases: clases === null ? null : Math.max(0, clases - (futuras.get(id) ?? 0)), p_admin: q.id });
  // Créditos que le quedan en cada disciplina (solo si no ha cambiado de tarifa: entonces se parte de los de la nueva).
  const quedan: Record<string, number> = {};
  for (const [k, v] of f.entries()) if (k.startsWith("p_") && /^\d+$/.test(String(v))) quedan[k.slice(2)] = Math.max(0, Number(v) - (futuras.get(`${id}|${k.slice(2)}`) ?? 0));
  if (!error && antes?.tipo_bono_id === texto(f, "tipo") && Object.keys(quedan).length) {
    const { error: e2 } = await q.db.rpc("ajustar_creditos", { p_bono: id, p_creditos: quedan, p_admin: q.id });
    if (e2) volver(ruta(f, "ajustes"), e2.message);
  }
  await anotar("Cambió una tarifa puesta", { persona: uuid(f, "persona"), detalle: await nombreDe("tipos_bono", uuid(f, "tipo")), si: !error });
  volver(ruta(f, "ajustes"), fallo(error, "Guardado"));
}

export async function quitarBono(f: FormData) {
  const q = await puerta(f);
  await exigirDuenoDe(q, "bonos", uuid(f, "id"));
  const { error } = await q.db.rpc("anular_bono", { p_bono: uuid(f, "id"), p_nota: "Quitado desde la ficha", p_admin: q.id });
  await anotar("Quitó una tarifa", { persona: uuid(f, "persona"), si: !error });
  volver(ruta(f, "ajustes"), fallo(error, "Tarifa quitada"));
}

export async function cobrar(f: FormData) {
  const q = await caja(f);
  await exigirDuenoDe(q, "pagos", uuid(f, "id"));
  const atras = f.get("desde") === "pagos" ? "/admin/pagos" : ruta(f, "pagos");
  const cuando = texto(f, "fecha") ? instanteMadrid(texto(f, "fecha"), texto(f, "hora")) : new Date();
  if (!cuando) volver(atras, "La fecha o la hora no son válidas");
  // Si al cobrar se cambia el importe, se corrige antes: mientras está pendiente no hay factura.
  if (texto(f, "importe")) {
    const importe = Math.round(Number(texto(f, "importe").replace(",", ".")) * 100);
    if (!Number.isFinite(importe) || importe < 0 || importe > 10_000_000) volver(atras, "El importe no es válido");
    const { data: p } = await q.db.from("pagos").select("importe_centimos, descuento_centimos").eq("id", uuid(f, "id")).maybeSingle();
    if (p && p.importe_centimos !== importe) {
      const { error: e1 } = await q.db.from("pagos").update({ importe_centimos: importe, importe_original_centimos: importe + (p.descuento_centimos ?? 0) }).eq("id", uuid(f, "id")).eq("estado", "pendiente");
      if (e1) volver(atras, "No se ha podido guardar el importe");
    }
  }
  const { error } = await q.db.rpc("cobrar_pago", { p_pago: uuid(f, "id"), p_pagado_en: cuando.toISOString(), p_metodo: metodo(f), p_nota: null, p_periodo: null, p_admin: q.id });
  if (!error) await q.db.rpc("reservar_fijas");
  const pagador = uuid(f, "persona");
  if (!error) after(() => alOcurrir(pagador, "pago"));
  await anotar("Marcó un pago como pagado", { persona: uuid(f, "persona"), si: !error });
  volver(atras, fallo(error, "Marcado como pagado"));
}

export async function anular(f: FormData) {
  const q = await caja(f);
  await exigirDuenoDe(q, "pagos", uuid(f, "id"));
  const { error } = await q.db.rpc("anular_pago", { p_pago: uuid(f, "id"), p_nota: "Anulado desde la ficha", p_admin: q.id });
  await anotar("Anuló un pago", { persona: uuid(f, "persona"), si: !error });
  volver(ruta(f, "pagos"), fallo(error, "Pago anulado"));
}

export async function congelar(f: FormData) {
  const { db } = await puerta(f);
  const persona = uuid(f, "persona");
  if (f.has("fin")) {
    await descongelar(persona, "manual");
    await anotar("Descongeló", { persona });
    volver(ruta(f, "ajustes"), "Descongelado/a");
  }
  const hasta = texto(f, "hasta", 10);
  const { error } = await db.from("profiles").update({ congelado: true, congelado_desde: new Date().toISOString(), congelado_hasta: hasta || null, congelado_motivo: texto(f, "motivo", 500) || "Sin motivo" }).eq("id", persona).eq("rol", "alumno");
  await anotar("Congeló", { persona, si: !error });
  volver(ruta(f, "ajustes"), fallo(error, "Congelado/a: no puede reservar"));
}

// Borra a la persona y todo lo suyo, salvo sus pagos y sus reservas pasadas.
export async function borrarCliente(f: FormData) {
  const q = await admin();
  const persona = uuid(f, "persona");
  const { data: p } = await q.db.from("profiles").select("rol, foto_path").eq("id", persona).single();
  if (!p || p.rol === "admin" || persona === q.id) volver(ruta(f, "ajustes"), "No se puede borrar");
  const borrado = await nombreDe("profiles", persona, "email");
  if (borrado) await q.db.from("equipo_miembros").delete().eq("email", borrado.toLowerCase());
  const { data: futuras } = await q.db.from("reservas").select("id, sesiones_clase!inner(empieza_en)").eq("user_id", persona).eq("estado", "reservada").gte("sesiones_clase.empieza_en", new Date().toISOString());
  for (const r of futuras ?? []) await q.db.rpc("cancelar_reserva", { p_user: persona, p_reserva: r.id, p_admin: q.id, p_devolver: false });
  // Antes de borrar se para lo que Stripe le esté cobrando.
  const { data: subs } = await q.db.from("ofertas").select("stripe_suscripcion").eq("cliente_id", persona).is("cancelada_en", null).not("stripe_suscripcion", "is", null);
  for (const s of subs ?? []) {
    const actual = await stripe("subscriptions/" + s.stripe_suscripcion);
    if (!actual || ((actual as { status?: string }).status !== "canceled" && !(await stripe("subscriptions/" + s.stripe_suscripcion, { cancel_at_period_end: "true" })))) volver(ruta(f, "ajustes"), "No se ha podido cancelar su suscripción en Stripe: cancélala antes de borrar");
  }
  if (p.foto_path) await q.db.storage.from("avatares").remove([p.foto_path]);

  // Sus pagos y sus reservas pasadas se quedan con su nombre; su correo queda en el registro de «ya estuvo».
  const { error } = await q.db.auth.admin.deleteUser(persona);
  if (error) volver(ruta(f, "ajustes"), "No se ha podido borrar: " + error.message);
  revalidatePath("/", "layout");
  await anotar("Borró un cliente", { cliente: borrado });
  redirect("/admin/clientes?m=" + encodeURIComponent("Cliente borrado"));
}

export async function ponerRutina(f: FormData) {
  await admin("Entrenamiento", "editar");
  const { db } = await puerta(f);
  const origen = texto(f, "rutina");
  const persona = uuid(f, "persona");
  if (!origen) volver(ruta(f, "entrenos"), "Elige una rutina");
  const { data, error } = await db.rpc("duplicar_rutina", { p_rutina: uuid(f, "rutina"), p_user_destino: persona, p_nombre: null });
  if (error) volver(ruta(f, "entrenos"), error.message);
  await anotar("Copió una rutina", { persona });
  redirect(`/admin/entreno/${data}?m=${encodeURIComponent("Copiada. Revísala y publícala.")}`);
}

export async function enlaceAcceso(_: string, f: FormData): Promise<string> {
  const q = await puerta(f);
  const { db } = q;
  await exigirNoEquipo(q, uuid(f, "persona"));
  const { data: p } = await db.from("profiles").select("email, rol").eq("id", uuid(f, "persona")).single();
  if (!p?.email || p.rol === "admin") return "No se puede";
  const { data, error } = await db.auth.admin.generateLink({ type: "recovery", email: p.email });
  if (error) return "No se ha podido crear el enlace";
  await anotar("Creó un enlace de acceso", { persona: uuid(f, "persona") });
  const { headers } = await import("next/headers");
  const h = await headers();
  const base = process.env.NEXT_PUBLIC_SITE_URL || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  return `${base}/auth/confirmar?token_hash=${data.properties.hashed_token}&type=recovery`;
}

export async function guardarUbicacion(f: FormData) {
  const q = await puerta(f);
  const persona = uuid(f, "persona");
  const { error } = await q.db.from("cliente_centros").upsert({ user_id: persona, todos: false, centros: texto(f, "ubicacion_id") ? [uuid(f, "ubicacion_id")] : [] }, { onConflict: "user_id" });
  await anotar("Cambió la ubicación", { persona: uuid(f, "persona"), si: !error });
  volver(ruta(f, "ajustes"), fallo(error, "Ubicación guardada"));
}

export async function anularEnlace(f: FormData) {
  const q = await puerta(f);
  await q.db.from("ofertas").update({ estado: "anulada" }).eq("id", uuid(f, "id")).eq("cliente_id", uuid(f, "persona")).eq("estado", "enviada");
  volver(ruta(f, "pagos"), "Enlace anulado");
}

export async function cancelarSuscripcion(f: FormData) {
  const q = await admin("Clientes", "editar");
  const persona = uuid(f, "persona");
  await exigirCliente(q, persona);
  const { data } = await q.db.from("ofertas").update({ cancelada_en: new Date().toISOString() }).eq("id", uuid(f, "id")).eq("cliente_id", persona).is("cancelada_en", null).select("stripe_suscripcion, bono_id, prueba_dias");
  // Cancelada durante la prueba: la primera cuota no se cobra y la tarifa acaba con la prueba.
  const o = data?.[0] as { bono_id: string | null; prueba_dias: number } | undefined;
  if (o?.prueba_dias && o.bono_id) {
    const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());
    const { data: quitadas } = await q.db.from("pagos").update({ estado: "anulado" }).eq("bono_id", o.bono_id).eq("estado", "pendiente").eq("es_matricula", false).gt("vence_en", hoy).select("vence_en");
    if (quitadas?.[0]?.vence_en) {
      // Se cierra la tarifa y, si tiene parte online, también esa.
      const { data: b } = await q.db.from("bonos").select("user_id, tipo_bono_id, creado_en").eq("id", o.bono_id).single();
      if (b) await q.db.from("bonos").update({ caduca_en: `${quitadas[0].vence_en}T22:00:00Z` }).eq("user_id", b.user_id).eq("tipo_bono_id", b.tipo_bono_id).eq("creado_en", b.creado_en);
    }
  }
  // Con tarjeta domiciliada, Stripe deja de cobrar al acabar el mes ya pagado.
  const sub = data?.[0]?.stripe_suscripcion as string | null | undefined;
  const parada = !sub || !!(await stripe("subscriptions/" + sub, { cancel_at_period_end: "true" }));
  await anotar("Canceló una suscripción", { persona, si: !!data?.length && parada });
  volver(`/admin/clientes/${persona}?v=pagos`, !data?.length ? "No se ha podido cancelar" : parada ? "Suscripción cancelada" : "Cancelada aquí. Revisa en Stripe que no siga cobrando");
}

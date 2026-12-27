"use server";

import { sincronizarFijas, huecoDeClase } from "@/lib/fijas";
import { anotar, duenoDe, nombreDe } from "@/lib/historial";
import { createAdminClient } from "@/lib/supabase/admin";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { exigirCliente, exigirDuenoDe, admin } from "@/lib/yo";
import { entero, texto, uuid, volver } from "@/lib/volver";
import { instanteMadrid } from "@/lib/fechas";
import { hoy, mas } from "@/lib/dia";
import { alOcurrir } from "@/lib/reglas";
import { avisarClaseCancelada, avisarReserva, personasEnEspera } from "@/lib/avisos";
import { plazaLibre } from "@/lib/reglas-clase";
import { deTipo, leerAjustes } from "@/lib/config-reservas";
import { motivosPropios } from "@/lib/motivos";

const limpio = (s: string) => s.replace(/[^a-z0-9=&-]/gi, "");
const ruta = (f: FormData) => "/admin/reservas?" + limpio(texto(f, "r", 120));
const fecha = (f: FormData, k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(texto(f, k)) ? texto(f, k) : null);
// Los ajustes de una clase tal como se guardan (en blanco = como su tipo de reserva).
const ajustesDe = (f: FormData) => { const { plazas, plazas_prueba, ...resto } = leerAjustes(f); return { plazas, plazas_prueba, resto, ubicacion: texto(f, "ubicacion", 120) || null, coach_id: texto(f, "coach_id") ? uuid(f, "coach_id") : null }; };
// Duración propia, si es online y su enlace.
function extrasDe(f: FormData) {
  const d = Number(texto(f, "duracion_min"));
  const enlace = texto(f, "enlace", 300);
  if (enlace && !/^https:\/\/\S+$/.test(enlace)) volver(ruta(f), "El enlace tiene que empezar por https://");
  const online = f.get("online") === "on";
  return { datos: { duracion_min: d >= 5 && d <= 600 ? Math.round(d) : null, online }, enlace: online ? enlace : "" };
}
async function guardarEnlaces(db: Db, tabla: "clase_enlaces" | "plantilla_enlaces", ids: string[], enlace: string) {
  const col = tabla === "clase_enlaces" ? "sesion_id" : "plantilla_clase_id";
  if (enlace) await db.from(tabla).upsert(ids.map((id) => ({ [col]: id, enlace })), { onConflict: col });
  else await db.from(tabla).delete().in(col, ids);
}
// Lo que coincide con el tipo de reserva no se guarda, para que siga cambiando con él.
function comoElTipo<T extends { espera_activa: number | null; espera_auto: number | null }>(x: T, t: Record<string, unknown> | null) {
  const g = deTipo(t);
  return { ...x, espera_activa: x.espera_activa === g.espera_activa ? null : x.espera_activa, espera_auto: x.espera_auto === g.espera_auto ? null : x.espera_auto };
}
const tipoEntero = async (db: Db, id: string) => (await db.from("tipos_clase").select("*").eq("id", id).maybeSingle()).data;
type Db = Awaited<ReturnType<typeof admin>>["db"];
// «Calistenia · mar 22 dic, 18:00», para que en el historial se sepa qué clase era.
async function nombreClase(sesion: string) {
  const { data } = await createAdminClient().from("sesiones_clase").select("empieza_en, tipos_clase(nombre)").eq("id", sesion).maybeSingle();
  if (!data) return "";
  const c = data as unknown as { empieza_en: string; tipos_clase: { nombre: string } | null };
  return `${c.tipos_clase?.nombre ?? "Clase"} · ${new Date(c.empieza_en).toLocaleString("es-ES", { timeZone: "Europe/Madrid", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`;
}
const horaDe = (f: FormData) => (/^\d{2}:\d{2}$/.test(texto(f, "hora")) ? texto(f, "hora") : null);

export async function apuntar(f: FormData) {
  const q = await admin("Reservas", "editar");
  await exigirCliente(q, uuid(f, "persona"));
  const persona = texto(f, "persona");
  if (!persona) volver(ruta(f), "Elige una persona");
  const sesion = uuid(f, "sesion");
  const { error } = await q.db.rpc("reservar_clase", { p_user: uuid(f, "persona"), p_sesion: sesion, p_admin: q.id });
  if (!error) {
    await q.db.from("lista_espera").delete().eq("sesion_id", sesion).eq("user_id", persona);
    after(async () => {
      await avisarReserva(persona, sesion);
      await alOcurrir(persona, "reserva");
    });
  }
  await anotar("Apuntó a una clase", { persona, detalle: await nombreClase(sesion), si: !error });
  volver(ruta(f), error ? error.message : "Apuntado/a");
}

export async function quitar(f: FormData) {
  const q = await admin("Reservas", "editar");
  await exigirDuenoDe(q, "reservas", uuid(f, "id"));
  const id = uuid(f, "id");
  const { data: r } = await q.db.from("reservas").select("sesion_id, user_id").eq("id", id).single();
  const devolver = f.get("devolver") === "si";
  const { error } = await q.db.rpc("cancelar_reserva", { p_user: r!.user_id, p_reserva: id, p_admin: q.id, p_devolver: devolver });
  if (!error) {
    await q.db.from("reservas").update({ quitada_por: q.id }).eq("id", id);
    await plazaLibre(r!.sesion_id);
  }
  const { data: despues } = await q.db.from("reservas").select("clase_devuelta, recuperar_hasta").eq("id", id).single();
  await anotar("Quitó de una clase", { persona: r!.user_id, detalle: await nombreClase(r!.sesion_id), si: !error });
  volver(ruta(f), error ? error.message : !devolver ? "Quitado/a; la clase cuenta" : despues?.recuperar_hasta ? "Quitado/a. Puede recuperar la clase en otro hueco" : despues?.clase_devuelta ? "Quitado/a y crédito devuelto" : "Quitado/a. Esa reserva no tenía bono, así que no hay crédito que devolver");
}

// Marca (o desmarca) que no vino: la clase cuenta, pero deja libre la plaza en la lista.
export async function noPresentado(f: FormData) {
  const q = await admin("Reservas", "editar");
  await exigirDuenoDe(q, "reservas", uuid(f, "id"));
  const id = uuid(f, "id");
  const vino = f.get("vino") === "si";
  const { data: r, error } = await q.db.from("reservas").update({ asistencia: vino ? null : "no_asistio", asistencia_en: new Date().toISOString() }).eq("id", id).eq("estado", "reservada").select("user_id, sesion_id").single();
  if (r) await anotar(vino ? "Quitó la marca de no presentado" : "Marcó como no presentado", { persona: r.user_id, detalle: await nombreClase(r.sesion_id), si: !error });
  volver(ruta(f), error ? "No se ha podido guardar" : vino ? "Vuelve a la clase" : "Marcado/a como no presentado/a");
}

export async function quitarEspera(f: FormData) {
  const q = await admin("Reservas", "editar");
  const { db } = q;
  await exigirDuenoDe(q, "lista_espera", uuid(f, "id"));
  const persona = await duenoDe("lista_espera", uuid(f, "id"));
  await db.from("lista_espera").delete().eq("id", uuid(f, "id"));
  await anotar("Quitó de la lista de espera", { persona });
  volver(ruta(f), "Quitado/a de la lista");
}

async function guardarMotivo(db: Db, motivo: string) {
  const antes = await motivosPropios(db);
  if (!antes.includes(motivo)) await db.from("ajustes").upsert({ clave: "motivos_cancelacion", valor: JSON.stringify([...antes, motivo]), actualizado_en: new Date().toISOString() }, { onConflict: "clave" });
}

export async function cancelarClase(f: FormData) {
  const q = await admin("Reservas", "editar");
  const sesion = uuid(f, "sesion");
  const dias = entero(f, "dias", 0, 60) ?? 0;
  const enEspera = await personasEnEspera(sesion);
  const propio = texto(f, "motivo_nuevo", 60);
  if (propio && f.get("guardar_motivo")) await guardarMotivo(q.db, propio);
  const { error } = await q.db.rpc("cancelar_clase", { p_sesion: sesion, p_motivo: [propio || (texto(f, "motivo_tipo") === "Otro" ? "" : texto(f, "motivo_tipo")), texto(f, "motivo")].filter(Boolean).join(" · ") || null, p_dias: dias, p_admin: q.id });
  if (!error) after(() => avisarClaseCancelada(sesion, dias, enEspera));
  await anotar("Canceló una clase", { detalle: await nombreClase(sesion), si: !error });
  volver(ruta(f), error ? error.message : "Clase cancelada y créditos devueltos");
}

// Configuración de una clase concreta ya publicada: hora, tipo y ajustes (en blanco = como su tipo de reserva).
export async function configurarClase(f: FormData) {
  const { db } = await admin("Reservas", "editar");
  const sesion = uuid(f, "sesion");
  const dia = fecha(f, "dia");
  const hora = horaDe(f);
  if (!dia || !hora) volver(ruta(f), "Falta la hora");
  const tipo = uuid(f, "tipo");
  const t = await tipoEntero(db, tipo);
  const x = comoElTipo(leerAjustes(f), t);
  const extra = extrasDe(f);
  const plazas = x.plazas ?? t?.plazas_max ?? 10;
  if (plazas < 1) volver(ruta(f), "Tiene que haber alguna plaza");
  const { plazas: _p, plazas_prueba: _pp, ...resto } = x;
  const { error } = await db.from("sesiones_clase").update({
    tipo_id: tipo, empieza_en: instanteMadrid(dia, hora)!.toISOString(), plazas, plazas_prueba: Math.min(x.plazas_prueba ?? t?.plazas_prueba ?? 0, plazas), ...resto, ...extra.datos, ubicacion: texto(f, "ubicacion", 120) || null, coach_id: texto(f, "coach_id") ? uuid(f, "coach_id") : null,
  }).eq("id", sesion);
  if (!error) { await guardarEnlaces(db, "clase_enlaces", [sesion], extra.enlace); await plazaLibre(sesion); }
  await anotar("Cambió una clase", { detalle: `${dia} ${hora}`, si: !error });
  volver(ruta(f), error ? "No se ha podido guardar. ¿Ya hay esa clase a esa hora?" : "Guardado");
}

export async function borrarClase(f: FormData) {
  const q = await admin("Reservas", "editar");
  const sesion = uuid(f, "sesion");
  const cual = await nombreClase(sesion);
  const { count } = await q.db.from("reservas").select("id", { count: "exact", head: true }).eq("sesion_id", sesion).eq("estado", "reservada");
  if (count) {
    const enEspera = await personasEnEspera(sesion);
    const { error: e1 } = await q.db.rpc("cancelar_clase", { p_sesion: sesion, p_motivo: "Clase eliminada", p_dias: 0, p_admin: q.id });
    if (e1) volver(ruta(f), e1.message);
    await avisarClaseCancelada(sesion, 0, enEspera);
  }
  const { error } = await q.db.from("sesiones_clase").delete().eq("id", sesion);
  await anotar("Eliminó una clase", { detalle: cual, si: !error });
  volver(ruta(f), error ? error.message : count ? "Clase eliminada y créditos devueltos" : "Clase quitada");
}

export async function publicar(f: FormData) {
  const { db } = await admin("Reservas", "editar");
  const desde = fecha(f, "desde");
  const hasta = fecha(f, "hasta");
  if (!desde || !hasta || hasta < desde) volver(ruta(f), "Revisa las fechas");
  if (hasta > mas(desde, 120)) volver(ruta(f), "Como mucho cuatro meses de una vez");
  const plantilla = uuid(f, "plantilla");
  if (texto(f, "seguro") !== "si") {
    const { count } = await db.from("sesiones_clase").select("id", { count: "exact", head: true })
      .gte("empieza_en", instanteMadrid(desde, "00:00")!.toISOString()).lt("empieza_en", instanteMadrid(mas(hasta, 1), "00:00")!.toISOString());
    if (count) redirect(`/admin/reservas?v=horarios&pp=${plantilla}&pd=${desde}&ph=${hasta}&pn=${count}`);
  }
  const { data, error } = await db.rpc("crear_clases_rango", { p_plantilla: plantilla, p_desde: desde, p_hasta: hasta });
  if (!error) {
    await db.from("publicaciones_horario").insert({ plantilla_id: plantilla, desde, hasta });
    await sincronizarFijas(db, plantilla);
  }
  await anotar("Publicó el horario", { detalle: `del ${desde} al ${hasta}`, si: !error });
  volver("/admin/reservas?v=horarios&s=" + desde, error ? error.message : `${data} clases publicadas`);
}

export async function anadirHora(f: FormData) {
  const { db } = await admin("Reservas", "editar");
  const hora = horaDe(f);
  const dias = f.getAll("dia_semana").map((x) => Number(x)).filter((x) => x >= 1 && x <= 7);
  if (!hora || !dias.length) volver(ruta(f), "Elige la hora y algún día");
  const tipo = uuid(f, "tipo");
  const aj = ajustesDe(f);
  const extra = extrasDe(f);
  const resto = comoElTipo(aj.resto, await tipoEntero(db, tipo));
  const { data: creadas, error } = await db.from("plantilla_clases").insert(dias.map((d) => ({ plantilla_id: uuid(f, "plantilla"), tipo_id: tipo, dia_semana: d, hora, plazas: aj.plazas, plazas_prueba: aj.plazas_prueba, ...resto, ...extra.datos, ubicacion: aj.ubicacion, coach_id: aj.coach_id }))).select("id");
  if (error) volver(ruta(f), "Alguna de esas horas ya está");
  await guardarEnlaces(db, "plantilla_enlaces", (creadas ?? []).map((c) => c.id as string), extra.enlace);
  const fijos = f.getAll("fijos").map(String).filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  if (fijos.length) {
    await db.from("plantilla_fijas").upsert(dias.flatMap((d) => fijos.map((u) => ({ plantilla_id: uuid(f, "plantilla"), user_id: u, tipo_id: tipo, dia_semana: d, hora }))), { onConflict: "plantilla_id,user_id,tipo_id,dia_semana,hora", ignoreDuplicates: true });
    await sincronizarFijas(db, uuid(f, "plantilla"));
  }
  await anotar("Añadió una clase a la plantilla", { detalle: hora });
  volver(ruta(f), "Clase añadida a la plantilla");
}

// Cambia el tipo, el día o la hora de una clase de la plantilla (sus plazas fijas la siguen).
export async function editarHora(f: FormData) {
  const { db } = await admin("Reservas", "editar");
  const id = uuid(f, "id");
  const hora = horaDe(f);
  const dia = entero(f, "dia_semana", 1, 7);
  if (!hora || !dia) volver(ruta(f), "Falta la hora");
  const { data: h } = await db.from("plantilla_clases").select("plantilla_id, tipo_id, dia_semana, hora").eq("id", id).single();
  const tipo = uuid(f, "tipo");
  const aj = ajustesDe(f);
  const extra = extrasDe(f);
  const resto = comoElTipo(aj.resto, await tipoEntero(db, tipo));
  const { error } = await db.from("plantilla_clases").update({ tipo_id: tipo, dia_semana: dia, hora, plazas: aj.plazas, plazas_prueba: aj.plazas_prueba, ...resto, ...extra.datos, ubicacion: aj.ubicacion, coach_id: aj.coach_id }).eq("id", id);
  if (error) volver(ruta(f), "Ya hay una clase así en la plantilla");
  await guardarEnlaces(db, "plantilla_enlaces", [id], extra.enlace);
  await db.from("plantilla_fijas").update({ tipo_id: tipo, dia_semana: dia, hora }).match({ plantilla_id: h!.plantilla_id, tipo_id: h!.tipo_id, dia_semana: h!.dia_semana, hora: h!.hora });
  await sincronizarFijas(db, h!.plantilla_id);
  await anotar("Cambió una clase de la plantilla", { detalle: hora });
  volver(ruta(f), "Guardado en la plantilla");
}

export async function devolverCredito(f: FormData) {
  const q = await admin("Reservas", "editar");
  await exigirDuenoDe(q, "reservas", uuid(f, "id"));
  const { data, error } = await q.db.rpc("devolver_reserva_cancelada", { p_reserva: uuid(f, "id"), p_admin: q.id });
  await anotar("Devolvió un crédito", { persona: await duenoDe("reservas", uuid(f, "id")), si: !error && !!data });
  volver(ruta(f), error ? error.message : data ? "Crédito devuelto" : "No había crédito que devolver");
}

export async function contarCredito(f: FormData) {
  const q = await admin("Reservas", "editar");
  await exigirDuenoDe(q, "reservas", uuid(f, "id"));
  const { error } = await q.db.rpc("contar_credito_reserva", { p_reserva: uuid(f, "id"), p_admin: q.id });
  await anotar("Contó un crédito", { persona: await duenoDe("reservas", uuid(f, "id")), si: !error });
  volver(ruta(f), error ? error.message : "Ahora el crédito cuenta: pasa a Cancelados");
}

// Una clase suelta, con la misma configuración que al editarla.
export async function crearClase(f: FormData) {
  const { db } = await admin("Reservas", "editar");
  const dia = fecha(f, "dia");
  const hora = horaDe(f);
  if (!dia || !hora) volver(ruta(f), "Falta el día o la hora");
  const tipo = uuid(f, "tipo");
  const t = await tipoEntero(db, tipo);
  const x = comoElTipo(leerAjustes(f), t);
  const extra = extrasDe(f);
  const plazas = x.plazas ?? t?.plazas_max ?? 10;
  const { plazas: _p, plazas_prueba: _pp, ...resto } = x;
  const { data: nueva, error } = await db.from("sesiones_clase").insert({ ...extra.datos, tipo_id: tipo, empieza_en: instanteMadrid(dia, hora)!.toISOString(), plazas, plazas_prueba: Math.min(x.plazas_prueba ?? t?.plazas_prueba ?? 0, plazas), ...resto, ubicacion: texto(f, "ubicacion", 120) || null, coach_id: texto(f, "coach_id") ? uuid(f, "coach_id") : null }).select("id").single();
  if (nueva) await guardarEnlaces(db, "clase_enlaces", [nueva.id as string], extra.enlace);
  await anotar("Creó una clase", { detalle: `${dia} ${hora}`, si: !error });
  volver(`/admin/reservas?v=horarios&s=${dia}`, error ? "No se ha podido. ¿Ya hay esa clase a esa hora?" : "Clase añadida");
}

export async function quitarHora(f: FormData) {
  const { db } = await admin("Reservas", "editar");
  const id = uuid(f, "id");
  const { data: h } = await db.from("plantilla_clases").select("plantilla_id, tipo_id, dia_semana, hora").eq("id", id).single();
  await db.from("plantilla_clases").delete().eq("id", id);
  if (h) {
    await db.from("plantilla_fijas").delete().match(h);
    await sincronizarFijas(db, h.plantilla_id);
  }
  await anotar("Quitó una clase de la plantilla", { detalle: h ? String(h.hora).slice(0, 5) : "" });
  volver(ruta(f), "Clase quitada de la plantilla. Las clases ya publicadas no cambian.");
}

export async function nuevaPlantilla(f: FormData) {
  const { db } = await admin("Reservas", "editar");
  const nombre = texto(f, "nombre", 60);
  if (nombre.length < 2) volver(ruta(f), "Ponle un nombre");
  const { data, error } = await db.from("plantillas_horario").insert({ nombre }).select("id").single();
  if (error) volver(ruta(f), "No se ha podido crear");
  const origen = texto(f, "copiar");
  if (origen) {
    const { data: filas } = await db.from("plantilla_clases").select("*").eq("plantilla_id", origen);
    for (const { id: viejo, creado_en: _c, ...x } of filas ?? []) {
      const { data: copia } = await db.from("plantilla_clases").insert({ ...x, plantilla_id: data.id }).select("id").single();
      const { data: e } = await db.from("plantilla_enlaces").select("enlace").eq("plantilla_clase_id", viejo).maybeSingle();
      if (copia && e) await db.from("plantilla_enlaces").insert({ plantilla_clase_id: copia.id, enlace: e.enlace });
    }
    const { data: fijos } = await db.from("plantilla_fijas").select("user_id, tipo_id, dia_semana, hora").eq("plantilla_id", origen);
    if (fijos?.length) await db.from("plantilla_fijas").insert(fijos.map((x) => ({ ...x, plantilla_id: data.id })));
  }
  await anotar("Creó una plantilla de horario", { detalle: nombre });
  redirect(`/admin/reservas?v=plantillas&p=${data.id}`);
}

export async function borrarPlantilla(f: FormData) {
  const { db } = await admin("Reservas", "editar");
  const cual = await nombreDe("plantillas_horario", uuid(f, "plantilla"));
  const { error } = await db.from("plantillas_horario").delete().eq("id", uuid(f, "plantilla"));
  await anotar("Borró una plantilla de horario", { detalle: cual, si: !error });
  volver("/admin/reservas?v=plantillas", error ? "No se ha podido" : "Plantilla borrada");
}

export async function ponerFija(f: FormData) {
  const q = await admin("Reservas", "editar");
  const { db } = q;
  if (texto(f, "persona")) await exigirCliente(q, uuid(f, "persona"));
  const persona = texto(f, "persona");
  if (!persona) volver(ruta(f), "Elige una persona");
  const { data: h } = await db.from("plantilla_clases").select("plantilla_id, tipo_id, dia_semana, hora, plazas").eq("id", uuid(f, "id")).single();
  const { data: t } = await db.from("tipos_clase").select("plazas_max").eq("id", h!.tipo_id).single();
  const tope = h!.plazas ?? t?.plazas_max ?? 10;
  const clave = { plantilla_id: h!.plantilla_id, tipo_id: h!.tipo_id, dia_semana: h!.dia_semana, hora: h!.hora };
  const { count } = await db.from("plantilla_fijas").select("id", { count: "exact", head: true }).match(clave);
  if ((count ?? 0) >= tope) volver(ruta(f), "Ya están ocupadas todas las plazas de esa hora");
  const { error } = await db.from("plantilla_fijas").insert({ user_id: uuid(f, "persona"), ...clave });
  if (!error) await sincronizarFijas(db, h!.plantilla_id);
  await anotar("Puso una plaza fija", { persona, si: !error });
  volver(ruta(f), !error ? "Plaza fija puesta" : error.code === "23505" ? "Ya la tiene" : "No se ha podido guardar");
}

// Plaza fija puesta desde una clase del horario: se guarda en su hora de la plantilla.
export async function ponerFijaClase(f: FormData) {
  const q = await admin("Reservas", "editar");
  const { db } = q;
  const persona = texto(f, "persona");
  if (!persona) volver(ruta(f), "Elige una persona");
  await exigirCliente(q, uuid(f, "persona"));
  const { data: s } = await db.from("sesiones_clase").select("tipo_id, empieza_en, plazas").eq("id", uuid(f, "sesion")).single();
  const h = s && (await huecoDeClase(db, s));
  if (!h) volver(ruta(f), "Esa hora no está en la plantilla publicada. Añádela primero a la plantilla");
  const clave = { plantilla_id: h!.plantilla_id, tipo_id: h!.tipo_id, dia_semana: h!.dia_semana, hora: h!.hora };
  const { count } = await db.from("plantilla_fijas").select("id", { count: "exact", head: true }).match(clave);
  if ((count ?? 0) >= (h!.plazas ?? s!.plazas)) volver(ruta(f), "Ya están ocupadas todas las plazas de esa hora");
  const { error } = await db.from("plantilla_fijas").insert({ user_id: uuid(f, "persona"), ...clave });
  if (!error) await sincronizarFijas(db, h!.plantilla_id);
  await anotar("Puso una plaza fija", { persona, si: !error });
  volver(ruta(f), !error ? "Plaza fija puesta" : error.code === "23505" ? "Ya la tiene" : "No se ha podido guardar");
}

// Pasa una plaza fija a otra hora de la misma plantilla.
export async function cambiarFija(f: FormData) {
  const q = await admin("Reservas", "editar");
  const { db } = q;
  await exigirDuenoDe(q, "plantilla_fijas", uuid(f, "id"));
  const id = uuid(f, "id");
  const persona = await duenoDe("plantilla_fijas", id);
  const { data: x } = await db.from("plantilla_fijas").select("plantilla_id").eq("id", id).single();
  const { data: h } = await db.from("plantilla_clases").select("tipo_id, dia_semana, hora, plazas, tipos_clase(plazas_max)").eq("id", uuid(f, "hora")).eq("plantilla_id", x!.plantilla_id).single();
  if (!h) volver(ruta(f), "Elige una hora de la misma plantilla");
  const clave = { tipo_id: h!.tipo_id, dia_semana: h!.dia_semana, hora: h!.hora };
  const { count } = await db.from("plantilla_fijas").select("id", { count: "exact", head: true }).match({ plantilla_id: x!.plantilla_id, ...clave });
  if ((count ?? 0) >= (h!.plazas ?? (h!.tipos_clase as unknown as { plazas_max: number | null } | null)?.plazas_max ?? 10)) volver(ruta(f), "Ya están ocupadas todas las plazas de esa hora");
  const { error } = await db.from("plantilla_fijas").update(clave).eq("id", id);
  if (!error) await sincronizarFijas(db, x!.plantilla_id);
  await anotar("Cambió una plaza fija de hora", { persona, si: !error });
  volver(ruta(f), !error ? "Plaza fija cambiada" : error.code === "23505" ? "Ya tiene esa hora" : "No se ha podido guardar");
}

export async function quitarFija(f: FormData) {
  const q = await admin("Reservas", "editar");
  const { db } = q;
  await exigirDuenoDe(q, "plantilla_fijas", uuid(f, "id"));
  const id = uuid(f, "id");
  const persona = await duenoDe("plantilla_fijas", id);
  const { data: x } = await db.from("plantilla_fijas").select("plantilla_id").eq("id", id).single();
  await db.from("plantilla_fijas").delete().eq("id", id);
  if (x) await sincronizarFijas(db, x.plantilla_id);
  await anotar("Quitó una plaza fija", { persona });
  volver(ruta(f), "Plaza fija quitada. Se liberan sus clases que aún no han pasado.");
}

// Cuántos días hay para recuperar una clase de plaza fija cancelada a tiempo: el general.
export async function guardarRecuperacion(f: FormData) {
  const { db } = await admin("Reservas", "editar");
  const dias = Number(f.get("dias") || NaN);
  const vuelta = "/admin/reservas?v=fijos";
  if (!Number.isInteger(dias) || dias < 0 || dias > 365) volver(vuelta, "Escribe un número entre 0 y 365");
  const { error } = await db.from("ajustes").upsert({ clave: "recuperacion_dias", valor: String(dias), actualizado_en: new Date().toISOString() }, { onConflict: "clave" });
  volver(vuelta, error ? "No se ha podido guardar" : "Guardado");
}

// El plazo propio de una persona (vacío = el general).
export async function guardarRecuperacionDe(f: FormData) {
  const { db } = await admin("Reservas", "editar");
  const persona = String(f.get("persona") ?? "");
  const texto = String(f.get("dias") ?? "").trim();
  const dias = texto === "" ? null : Number(texto);
  const vuelta = "/admin/reservas?v=fijos";
  if (!/^[0-9a-f-]{36}$/.test(persona) || (dias !== null && (!Number.isInteger(dias) || dias < 0 || dias > 365))) volver(vuelta, "Escribe un número entre 0 y 365");
  const { error } = await db.from("profiles").update({ recuperacion_dias: dias }).eq("id", persona);
  volver(vuelta, error ? "No se ha podido guardar" : "Guardado");
}

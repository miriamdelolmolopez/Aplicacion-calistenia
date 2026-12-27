"use server";

import { after } from "next/server";
import { yo } from "@/lib/yo";
import { aviso } from "@/lib/acceso";
import { uuid, volver } from "@/lib/volver";
import { createAdminClient } from "@/lib/supabase/admin";
import { estaCongelado } from "@/lib/congelados";
import { enSoloLectura } from "@/lib/como";
import { alOcurrir } from "@/lib/reglas";
import { avisarAdminCancelacion, avisarAdminReserva, avisarCancelacionAlumno, avisarReserva } from "@/lib/avisos";
import { avanzar, plazaLibre } from "@/lib/reglas-clase";

const ERRORES: [string, string, string][] = [
  ["Reservas cerradas", "Las reservas de esta clase ya están cerradas", "Bookings for this class are closed"],
  ["Turno de otra persona", "Ahora es el turno de otra persona de la lista", "It is someone else's turn on the waiting list"],
  ["reservada para la lista", "La plaza es para la lista de espera", "That spot is for the waiting list"],
  ["Completa tus datos", "Completa antes tus datos", "Please complete your details first"],
  ["completa", "La clase está completa", "The class is full"],
  ["ya ha empezado", "La clase ya ha empezado", "The class has started"],
  ["Tienes plaza fija", "Tienes plaza fija: si no puedes venir, avísanos y te apuntamos", "You have a fixed spot: if you cannot make it, tell us and we will book you in"],
  ["Todavía no se puede", "Todavía no se puede reservar", "Booking is not open yet"],
  ["Ya tienes plaza", "Ya tienes plaza", "You already have a spot"],
  ["caduca", "Tu bono caduca antes de esa clase", "Your pass expires before that class"],
  ["bono", "No tienes créditos para esta clase", "You have no credits for this class"],
  ["gasta", "No te queda crédito libre: el resto ya lo tienes reservado o gastado", "No free credit: the rest is already booked or used"],
  ["Solo los alumnos", "Solo alumnos/as con bono", "Only students with a pass"],
];

async function preparar(f: FormData) {
  const q = await yo();
  const vuelta = "/clases" + (f.get("v") ? "?" + String(f.get("v")).replace(/[^a-z0-9=&-]/gi, "") : "");
  if (await enSoloLectura()) volver(vuelta, q.t("Solo lectura", "Read only"));
  const fallo = (m: string) => {
    const e = ERRORES.find(([trozo]) => m.includes(trozo));
    return e ? q.t(e[1], e[2]) : q.t("No se ha podido hacer", "That did not work");
  };
  return { q, vuelta, fallo, db: createAdminClient(), sesion: uuid(f, "sesion") };
}

export async function reservar(f: FormData) {
  const { q, vuelta, fallo, db, sesion } = await preparar(f);
  if (await estaCongelado(q.id)) volver(vuelta, q.t("Tu bono está congelado", "Your pass is frozen"));
  if (q.conReservas === "caducado" || q.conReservas === "bloqueado") volver(vuelta, aviso(q.conReservas, q.en)!);
  let r = await db.rpc("reservar_propia", { p_user: q.id, p_sesion: sesion });
  // Antes de aplicar el paso 124 en la base de datos se reserva como siempre.
  if (r.error?.code === "PGRST202") r = await db.rpc("reservar_clase", { p_user: q.id, p_sesion: sesion, p_admin: null });
  if (r.error) {
    // Tarifa en vigor con todas las clases ya usadas o reservadas.
    const { data: b } = await db.from("bonos").select("estado, clases_restantes").eq("user_id", q.id).neq("servicio", "online").in("estado", ["activo", "en_cola", "agotado"]);
    const sinReservas = !!b?.length && b.every((x) => x.clases_restantes <= 0) && /bono|gasta|clase de prueba/i.test(r.error.message);
    volver(vuelta, sinReservas ? q.t("Reservas insuficientes", "Not enough bookings left") : fallo(r.error.message));
  }
  after(async () => {
    await avisarReserva(q.id, sesion);
    await avisarAdminReserva(q.id, sesion);
    await alOcurrir(q.id, "reserva");
  });
  volver(vuelta, q.t("Plaza reservada", "Spot booked"));
}

export async function cancelar(f: FormData) {
  const { q, vuelta, fallo, db, sesion } = await preparar(f);
  const { data: reserva } = await db.from("reservas").select("id").eq("sesion_id", sesion).eq("user_id", q.id).eq("estado", "reservada").maybeSingle();
  if (!reserva) volver(vuelta, fallo(""));
  const { data, error } = await db.rpc("cancelar_reserva", { p_user: q.id, p_reserva: reserva.id, p_admin: null, p_devolver: null });
  if (error) volver(vuelta, fallo(error.message));
  const devuelta = data !== "perdida";
  after(async () => {
    await avisarCancelacionAlumno(q.id, sesion, devuelta);
    await avisarAdminCancelacion(q.id, sesion, devuelta);
    await plazaLibre(sesion);
    await alOcurrir(q.id, "cancelacion");
  });
  volver(vuelta, data === "recupera" ? q.t("Cancelada. Puedes recuperarla en otro hueco", "Cancelled. You can rebook it in another class") : devuelta ? q.t("Cancelada. Crédito devuelto", "Cancelled. Credit returned") : q.t("Cancelada. La clase cuenta", "Cancelled. The class counts"));
}

export async function apuntarEspera(f: FormData) {
  const { q, vuelta, fallo, db, sesion } = await preparar(f);
  if (q.conReservas === "caducado" || q.conReservas === "bloqueado") volver(vuelta, aviso(q.conReservas, q.en)!);
  const { error } = await db.rpc("unirse_lista_espera", { p_user: q.id, p_sesion: sesion });
  if (error) volver(vuelta, fallo(error.message));
  await avanzar(sesion);
  volver(vuelta, q.t("Estás en la lista de espera", "You are on the waiting list"));
}

export async function salirEspera(f: FormData) {
  const { q, vuelta, fallo, db, sesion } = await preparar(f);
  const { error } = await db.rpc("salir_lista_espera", { p_user: q.id, p_sesion: sesion });
  if (error) volver(vuelta, fallo(error.message));
  await avanzar(sesion);
  volver(vuelta, q.t("Has salido de la lista", "You left the list"));
}

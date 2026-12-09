"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Estado } from "../acciones";

function limpiarNombre(valor: FormDataEntryValue | null): string {
  return String(valor ?? "").trim().replace(/\s+/g, " ");
}

function refrescar() {
  revalidatePath("/admin/horarios");
}

// Siguiente posición libre de la lista (null si todavía falta ejecutar el archivo 068 en Supabase).
async function siguienteOrden(admin: ReturnType<typeof createAdminClient>): Promise<number | null> {
  const { data, error } = await admin.from("plantillas_horario").select("orden");
  if (error) return null;
  return Math.max(0, ...(data ?? []).map((p) => Number(p.orden) || 0)) + 10;
}

export async function crearPlantilla(_previo: Estado, formData: FormData): Promise<Estado> {
  await requireAdmin("presenciales");
  const nombre = limpiarNombre(formData.get("nombre"));
  if (nombre.length < 1 || nombre.length > 60) return { error: "Escribe un nombre (hasta 60 letras)." };

  const admin = createAdminClient();
  const orden = await siguienteOrden(admin);
  const { error } = await admin.from("plantillas_horario").insert(orden === null ? { nombre } : { nombre, orden });
  if (error) {
    return { error: error.code === "23505" ? "Ya hay una plantilla con ese nombre." : "No se ha podido crear." };
  }
  refrescar();
  return { mensaje: "Plantilla creada. Ábrela para añadirle clases." };
}

// Nombre, orden de aparición y si está activa, de una vez.
export async function guardarPlantilla(id: string, datos: { nombre: string; orden: number; activa: boolean }): Promise<Estado> {
  await requireAdmin("presenciales");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "No se ha encontrado la plantilla." };
  const nombre = limpiarNombre(datos.nombre);
  if (nombre.length < 1 || nombre.length > 60) return { error: "Escribe un nombre (hasta 60 letras)." };
  const orden = Math.floor(Number(datos.orden));
  if (!(orden >= 0 && orden <= 9999)) return { error: "El orden es un número de 0 a 9999." };

  const { error } = await createAdminClient().from("plantillas_horario").update({ nombre, orden, activa: !!datos.activa }).eq("id", id);
  if (error) {
    if (error.code === "23505") return { error: "Ya hay una plantilla con ese nombre." };
    return { error: "No se ha podido guardar. ¿Está ejecutado el archivo 068 en Supabase?" };
  }
  refrescar();
  revalidatePath("/admin/horario");
  return { mensaje: "Guardado." };
}

export async function renombrarPlantilla(_previo: Estado, formData: FormData): Promise<Estado> {
  await requireAdmin("presenciales");
  const nombre = limpiarNombre(formData.get("nombre"));
  if (nombre.length < 1 || nombre.length > 60) return { error: "Escribe un nombre (hasta 60 letras)." };

  const { error } = await createAdminClient()
    .from("plantillas_horario")
    .update({ nombre })
    .eq("id", String(formData.get("id") ?? ""));
  if (error) {
    return { error: error.code === "23505" ? "Ya hay una plantilla con ese nombre." : "No se ha podido guardar." };
  }
  refrescar();
  return { mensaje: "Nombre guardado." };
}

// Copia la plantilla con todas sus clases, con el nombre «… (copia)».
export async function duplicarPlantilla(_previo: Estado, formData: FormData): Promise<Estado> {
  await requireAdmin("presenciales");
  const admin = createAdminClient();
  const id = String(formData.get("id") ?? "");

  const { data: origen } = await admin.from("plantillas_horario").select("nombre").eq("id", id).maybeSingle();
  if (!origen) return { error: "No se ha encontrado la plantilla." };

  const { data: existentes } = await admin.from("plantillas_horario").select("nombre");
  const usados = new Set((existentes ?? []).map((p) => p.nombre.toLowerCase()));
  let nombre = `${origen.nombre} (copia)`.slice(0, 60);
  for (let n = 2; usados.has(nombre.toLowerCase()); n++) nombre = `${origen.nombre} (copia ${n})`.slice(0, 60);

  const orden = await siguienteOrden(admin);
  const { data: nueva, error } = await admin.from("plantillas_horario").insert(orden === null ? { nombre } : { nombre, orden }).select("id").single();
  if (error || !nueva) return { error: "No se ha podido duplicar." };

  const { data: clases } = await admin
    .from("plantilla_clases")
    .select("tipo_id, dia_semana, hora, plazas, plazas_prueba, coach_id")
    .eq("plantilla_id", id);
  if (clases && clases.length > 0) {
    const { error: falloClases } = await admin
      .from("plantilla_clases")
      .insert(clases.map((c) => ({ ...c, plantilla_id: nueva.id })));
    if (falloClases) {
      await admin.from("plantillas_horario").delete().eq("id", nueva.id);
      return { error: "No se ha podido duplicar." };
    }
  }
  refrescar();
  return { mensaje: `Duplicada como «${nombre}».` };
}

export async function marcarPrincipal(_previo: Estado, formData: FormData): Promise<Estado> {
  await requireAdmin("presenciales");
  const admin = createAdminClient();
  const id = String(formData.get("id") ?? "");

  await admin.from("plantillas_horario").update({ principal: false }).eq("principal", true);
  const { error } = await admin.from("plantillas_horario").update({ principal: true }).eq("id", id);
  if (error) return { error: "No se ha podido cambiar." };
  refrescar();
  revalidatePath("/admin/clases");
  return { mensaje: "Ahora es la plantilla principal." };
}

export async function borrarPlantilla(_previo: Estado, formData: FormData): Promise<Estado> {
  await requireAdmin("presenciales");
  const admin = createAdminClient();
  const id = String(formData.get("id") ?? "");

  const { data } = await admin.from("plantillas_horario").select("principal").eq("id", id).maybeSingle();
  if (!data) return { error: "No se ha encontrado la plantilla." };
  if (data.principal) return { error: "No se puede borrar la plantilla principal. Marca otra como principal antes." };

  const { error } = await admin.from("plantillas_horario").delete().eq("id", id);
  if (error) return { error: "No se ha podido borrar." };
  refrescar();
  return { mensaje: "Plantilla borrada. Las clases que ya se crearon con ella no cambian." };
}

// Plazas para invitados/as: vacío = las del tipo de clase (null); si no, un número de 0 a 100.
function plazasInvitados(formData: FormData): number | null | "mal" {
  const t = String(formData.get("plazas_prueba") ?? "").trim();
  if (t === "") return null;
  const n = Number(t);
  return Number.isInteger(n) && n >= 0 && n <= 100 ? n : "mal";
}

// Los días de la semana marcados (1 = lunes … 7 = domingo), sin repetir.
function diasMarcados(formData: FormData): number[] {
  return [...new Set(formData.getAll("dia").map(Number))].filter((d) => Number.isInteger(d) && d >= 1 && d <= 7).sort((a, b) => a - b);
}

export async function anadirClase(_previo: Estado, formData: FormData): Promise<Estado> {
  await requireAdmin("presenciales");
  const dias = diasMarcados(formData);
  const hora = String(formData.get("hora") ?? "");
  const plazasTexto = String(formData.get("plazas") ?? "").trim();
  const plazas = plazasTexto === "" ? null : Number(plazasTexto);

  if (dias.length === 0) return { error: "Marca al menos un día." };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return { error: "Escribe la hora, por ejemplo 18:35." };
  if (plazas !== null && (!Number.isInteger(plazas) || plazas < 1 || plazas > 100)) {
    return { error: "Las plazas van de 1 a 100 (o déjalo vacío para usar las del tipo de clase)." };
  }

  const invitados = plazasInvitados(formData);
  if (invitados === "mal") return { error: "Las plazas para invitados/as van de 0 a 100 (o déjalo vacío)." };
  if (invitados !== null && plazas !== null && invitados > plazas) return { error: "Las plazas para invitados/as no pueden ser más que las plazas." };
  if (!String(formData.get("coach") ?? "")) return { error: "Elige quién da la clase." };

  const admin = createAdminClient();
  const plantillaId = String(formData.get("plantillaId") ?? "");
  let anadidas = 0;
  let repetidas = 0;
  for (const dia of dias) {
    const { error } = await admin.from("plantilla_clases").insert({
      plantilla_id: plantillaId,
      tipo_id: String(formData.get("tipo") ?? ""),
      dia_semana: dia,
      hora,
      plazas,
      plazas_prueba: invitados,
      coach_id: String(formData.get("coach") ?? "") || null,
    });
    if (!error) anadidas += 1;
    else if (error.code === "23505") repetidas += 1;
    else return { error: "No se ha podido añadir." };
  }
  refrescar();
  if (anadidas === 0) return { error: dias.length === 1 ? "Esa clase ya está en la plantilla a esa hora." : "Esas clases ya están en la plantilla a esa hora." };
  return { mensaje: anadidas === 1 ? "Clase añadida." : `Se han añadido ${anadidas} clases.` + (repetidas ? ` ${repetidas} ya estaban.` : "") };
}

// Mueve una clase de la plantilla a otro día y hora (al arrastrarla en la cuadrícula).
export async function moverClasePlantilla(id: string, dia: number, hora: string): Promise<Estado> {
  await requireAdmin("presenciales");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !Number.isInteger(dia) || dia < 1 || dia > 7 || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return { error: "No se puede mover." };
  const { error } = await createAdminClient().from("plantilla_clases").update({ dia_semana: dia, hora }).eq("id", id);
  if (error) return { error: error.code === "23505" ? "Ya hay esa clase en la plantilla a esa hora." : "No se ha podido mover." };
  refrescar();
  return {};
}

// Cambia una clase de la plantilla (tipo, hora, plazas, coach). Si se marcan varios días, la clase pasa al primero y se copia en los demás.
export async function editarClasePlantilla(_previo: Estado, formData: FormData): Promise<Estado> {
  await requireAdmin("presenciales");
  const id = String(formData.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "No se ha encontrado la clase." };
  const dias = diasMarcados(formData);
  const hora = String(formData.get("hora") ?? "");
  const plazasTexto = String(formData.get("plazas") ?? "").trim();
  const plazas = plazasTexto === "" ? null : Number(plazasTexto);
  if (dias.length === 0) return { error: "Marca al menos un día." };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return { error: "Escribe la hora, por ejemplo 18:35." };
  if (plazas !== null && (!Number.isInteger(plazas) || plazas < 1 || plazas > 100)) return { error: "Las plazas van de 1 a 100 (o déjalo vacío para usar las del tipo de clase)." };
  const invitados = plazasInvitados(formData);
  if (invitados === "mal") return { error: "Las plazas para invitados/as van de 0 a 100 (o déjalo vacío)." };
  if (invitados !== null && plazas !== null && invitados > plazas) return { error: "Las plazas para invitados/as no pueden ser más que las plazas." };
  const coach = String(formData.get("coach") ?? "");
  if (!coach) return { error: "Elige quién da la clase." };
  const tipo = String(formData.get("tipo") ?? "");

  const admin = createAdminClient();
  const { data: actual } = await admin.from("plantilla_clases").select("plantilla_id").eq("id", id).maybeSingle();
  if (!actual) return { error: "No se ha encontrado la clase." };

  // «Duplicar»: la clase original se queda como está y se crean copias en los días marcados.
  if (formData.get("copiar") === "on") {
    let copiadas = 0;
    for (const dia of dias) {
      const { error } = await admin.from("plantilla_clases").insert({ plantilla_id: actual.plantilla_id, tipo_id: tipo, dia_semana: dia, hora, plazas, plazas_prueba: invitados, coach_id: coach });
      if (!error) copiadas += 1;
      else if (error.code !== "23505") return { error: "No se ha podido duplicar." };
    }
    refrescar();
    if (copiadas === 0) return { error: "Ya hay esa clase en la plantilla a esa hora y día. Cambia el día o la hora." };
    return { mensaje: copiadas === 1 ? "Clase duplicada." : `Se han creado ${copiadas} copias.` };
  }

  const { error } = await admin.from("plantilla_clases").update({ tipo_id: tipo, dia_semana: dias[0], hora, plazas, plazas_prueba: invitados, coach_id: coach }).eq("id", id);
  if (error) return { error: error.code === "23505" ? "Ya hay esa clase en la plantilla a esa hora." : "No se ha podido guardar." };
  for (const dia of dias.slice(1)) {
    await admin.from("plantilla_clases").insert({ plantilla_id: actual.plantilla_id, tipo_id: tipo, dia_semana: dia, hora, plazas, plazas_prueba: invitados, coach_id: coach });
  }
  refrescar();
  return { mensaje: "Guardado." };
}

export async function quitarClase(_previo: Estado, formData: FormData): Promise<Estado> {
  await requireAdmin("presenciales");
  const { error } = await createAdminClient()
    .from("plantilla_clases")
    .delete()
    .eq("id", String(formData.get("id") ?? ""));
  if (error) return { error: "No se ha podido quitar." };
  refrescar();
  return {};
}

// Publica (crea) las clases de una plantilla entre dos fechas, ambas incluidas.
export async function aplicarPlantilla(_previo: Estado, formData: FormData): Promise<Estado> {
  await requireAdmin("presenciales");
  const desde = String(formData.get("desde") ?? "");
  const hasta = String(formData.get("hasta") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta)) {
    return { error: "Elige el día de inicio y el día final." };
  }
  if (hasta < desde) return { error: "El día final no puede ser anterior al inicial." };
  const dias = (Date.parse(hasta) - Date.parse(desde)) / 86400000 + 1;
  if (dias > 120) return { error: "Elige como máximo 120 días seguidos (unos 4 meses)." };

  const { data, error } = await createAdminClient().rpc("crear_clases_rango", {
    p_plantilla: String(formData.get("id") ?? ""),
    p_desde: desde,
    p_hasta: hasta,
    ...(formData.get("pasadas") === "on" ? { p_pasadas: true } : {}),
  });
  if (error) return { error: formData.get("pasadas") === "on" ? "No se han podido publicar las clases. ¿Está ejecutado el archivo 069 en Supabase?" : "No se han podido publicar las clases." };

  revalidatePath("/admin/clases");
  const n = Number(data ?? 0);
  return {
    mensaje:
      n === 0
        ? "No se ha creado ninguna clase: ya existían todas (o esas fechas ya han pasado: marca «Incluir días pasados» si quieres crearlas)."
        : `Se han publicado ${n} ${n === 1 ? "clase" : "clases"}. Las que ya existían no se han tocado.`,
  };
}

"use server";

import { anotar, nombreDe } from "@/lib/historial";
import { redirect } from "next/navigation";
import { admin } from "@/lib/yo";
import { entero, texto, uuid, volver } from "@/lib/volver";
import { leerAjustes } from "@/lib/config-reservas";

const AQUI = "/admin/reservas/tipos";

// ¿Hay otras clases que usen este mismo apartado de créditos?
async function comparten(db: Awaited<ReturnType<typeof admin>>["db"], disciplina: string, menos: string) {
  const { count } = await db.from("tipos_clase").select("id", { count: "exact", head: true }).eq("disciplina_id", disciplina).neq("id", menos);
  return !!count;
}

// Las tarifas que dan acceso clase a clase: la nueva entra donde estén las que comparten bonos con ella.
async function ponerEnTarifas(db: Awaited<ReturnType<typeof admin>>["db"], tipo: string, disciplina: string | null) {
  await db.from("tarifa_tipos").delete().eq("tipo_id", tipo);
  if (!disciplina) return;
  const { data: hermanas } = await db.from("tipos_clase").select("id").eq("disciplina_id", disciplina).neq("id", tipo);
  if (!hermanas?.length) return;
  const { data: suyas } = await db.from("tarifa_tipos").select("tarifa_id").in("tipo_id", hermanas.map((h) => h.id));
  const tarifas = [...new Set((suyas ?? []).map((x) => x.tarifa_id as string))];
  if (tarifas.length) await db.from("tarifa_tipos").insert(tarifas.map((tarifa_id) => ({ tarifa_id, tipo_id: tipo })));
}

export async function guardarTipo(f: FormData) {
  const { db } = await admin("Reservas", "editar");
  const id = texto(f, "id") ? uuid(f, "id") : null;
  const vuelta = AQUI + "/" + (id ?? "nuevo");
  const nombre = texto(f, "nombre", 60);
  if (nombre.length < 2) volver(vuelta, "Ponle un nombre");
  const x = leerAjustes(f);
  const plazas = Math.max(1, Math.min(100, x.plazas ?? 10));
  const prueba = f.has("permite_prueba") ? Math.min(plazas, x.plazas_prueba ?? 2) : 0;
  const st = texto(f, "servicio_tipo");
  const { data: stOk } = await db.from("tipos_servicio").select("clave").eq("clave", st).maybeSingle();
  const color = texto(f, "color", 7);
  const v = {
    color: /^#[0-9a-f]{6}$/i.test(color) ? color : null, color_texto: null,
    servicio_tipo: stOk ? st : plazas <= 1 ? "personal_presencial" : "grupal_presencial",
    nombre, nombre_en: null, servicio: plazas <= 1 ? "individual" : "grupal", ubicacion: texto(f, "ubicacion", 120) || null, descripcion: texto(f, "descripcion", 600) || null,
    duracion_min: entero(f, "duracion_min", 15, 300) ?? 60, activo: true,
    plazas_max: plazas, plazas_prueba: prueba, reserva_dias_max: x.reserva_dias_max == null ? null : Math.max(1, Math.min(90, x.reserva_dias_max)),
    apertura_dia: x.apertura_dia, apertura_min: x.apertura_min, cierre_min: x.cierre_min, cancelacion_horas: x.cancelacion_horas == null ? null : Math.min(720, x.cancelacion_horas),
    lista_espera: x.espera_activa !== 0, espera_auto: x.espera_auto === 1, espera_minutos: x.espera_minutos, espera_hasta_horas: x.espera_hasta_horas,
    minimo_alumnos: x.minimo_personas ?? 0, minimo_horas: x.minimo_horas == null ? null : Math.max(1, Math.min(72, x.minimo_horas)),
  };
  // «¿Con qué bonos se puede reservar?»: los mismos que otra clase (comparten apartado de créditos) o los suyos propios.
  const elegido = texto(f, "bonos", 40);
  if (!elegido) volver(vuelta, "Elige con qué bonos se puede reservar");
  const igual = elegido === "propios" ? null : uuid(f, "bonos");
  const antes = id ? ((await db.from("tipos_clase").select("disciplina_id").eq("id", id).single()).data?.disciplina_id as string | null) ?? null : null;
  const compartida = !!(id && antes && (await comparten(db, antes, id)));
  let disciplina = igual ?? antes;
  let nueva: string | null = null;
  if (!igual && (!id || compartida)) {
    let { data: d } = await db.from("disciplinas").insert({ nombre }).select("id").single();
    if (!d) d = (await db.from("disciplinas").insert({ nombre: `${nombre} (${Date.now() % 10000})` }).select("id").single()).data;
    if (!d) volver(vuelta, "No se ha podido guardar");
    disciplina = nueva = d!.id as string;
  }
  let tipo = id;
  if (id) {
    const { error } = await db.from("tipos_clase").update({ ...v, disciplina_id: disciplina }).eq("id", id);
    if (error) volver(vuelta, error.code === "23505" ? "Ya hay uno con ese nombre" : "No se ha podido guardar");
    // Solo cambia de nombre su apartado si no lo comparte con otras («Pino» sigue siendo «Pino»).
    if (disciplina && disciplina === antes && !compartida) await db.from("disciplinas").update({ nombre }).eq("id", disciplina);
  } else {
    const { data, error } = await db.from("tipos_clase").insert({ ...v, disciplina_id: disciplina }).select("id").single();
    if (error) {
      if (nueva) await db.from("disciplinas").delete().eq("id", nueva);
      volver(vuelta, error.code === "23505" ? "Ya hay uno con ese nombre" : "No se ha podido crear");
    }
    tipo = data!.id as string;
  }
  // Al cambiar de bonos, se apunta (o se quita) también en las flexibles, sueltas y de prueba. Si no cambia, no se toca.
  if (!id || disciplina !== antes) await ponerEnTarifas(db, tipo!, igual);
  await anotar(id ? "Cambió un tipo de reserva" : "Creó un tipo de reserva", { detalle: nombre });
  redirect(AQUI + "?m=" + encodeURIComponent("Guardado"));
}

export async function duplicarTipo(f: FormData) {
  const { db } = await admin("Reservas", "editar");
  const { data: t } = await db.from("tipos_clase").select("*").eq("id", uuid(f, "id")).single();
  if (!t) volver(AQUI, "No existe");
  const nombre = `${t!.nombre} (copia)`;
  const { id: original, creado_en: _c, ...resto } = t!;
  const { data: copia, error } = await db.from("tipos_clase").insert({ ...resto, nombre }).select("id").single();
  if (error) volver(AQUI, error.code === "23505" ? "Ya hay una copia: cámbiale el nombre primero" : "No se ha podido duplicar");
  const { data: en } = await db.from("tarifa_tipos").select("tarifa_id").eq("tipo_id", original);
  if (en?.length) await db.from("tarifa_tipos").insert(en.map((x) => ({ tarifa_id: x.tarifa_id, tipo_id: copia!.id })));
  await anotar("Duplicó un tipo de reserva", { detalle: nombre });
  volver(AQUI, "Duplicado");
}

export async function eliminarTipo(f: FormData) {
  const { db } = await admin("Reservas", "editar");
  const id = uuid(f, "id");
  const { data: t } = await db.from("tipos_clase").select("disciplina_id").eq("id", id).single();
  const suya = t?.disciplina_id && !(await comparten(db, t.disciplina_id, id)) ? (t.disciplina_id as string) : null;
  const [{ count: clases }, { count: plant }, { count: tarifas }] = await Promise.all([
    db.from("sesiones_clase").select("id", { count: "exact", head: true }).eq("tipo_id", id),
    db.from("plantilla_clases").select("id", { count: "exact", head: true }).eq("tipo_id", id),
    suya ? db.from("tarifa_creditos").select("tarifa_id", { count: "exact", head: true }).eq("disciplina_id", suya) : Promise.resolve({ count: 0 }),
  ]);
  if (clases) volver(AQUI, "Tiene clases publicadas o pasadas: no se puede eliminar para no perder el historial");
  if (plant) volver(AQUI, "Está en una plantilla de horario: quítalo de ahí primero");
  if (tarifas) volver(AQUI, "Hay tarifas que lo usan: quítalo de ellas primero");
  const cual = await nombreDe("tipos_clase", id);
  const { error } = await db.from("tipos_clase").delete().eq("id", id);
  if (error) volver(AQUI, "No se ha podido eliminar");
  if (suya) await db.from("disciplinas").delete().eq("id", suya);
  await anotar("Eliminó un tipo de reserva", { detalle: cual });
  volver(AQUI, "Eliminado");
}

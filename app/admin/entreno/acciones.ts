"use server";

import { anotar, duenoDe, nombreDe } from "@/lib/historial";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { exigirCliente, exigirDuenoDe, admin } from "@/lib/yo";
import { texto, uuid, volver } from "@/lib/volver";
import { TIPOS, MUSCULOS } from "@/lib/ejercicios";
import { DIFICULTADES_NUEVAS, type Programa, type Sesion } from "@/lib/entrenamiento";
import { limpiarSeries, objetivosDe } from "@/lib/programa";
import { sesionDeBiblioteca } from "./datos";

const UUID = /^[0-9a-f-]{36}$/i;
const LISTA = "/admin/entreno";

// ---------- Rutinas y sesiones (lista) ----------

// clase: «programa» (rutina) o «entrenamiento» (sesión de la biblioteca). Con «persona» la rutina es de esa persona.
export async function crear(f: FormData) {
  const q = await admin("Entrenamiento", "editar");
  const { db } = q;
  if (texto(f, "persona")) await exigirCliente(q, uuid(f, "persona"));
  const clase = texto(f, "clase") === "entrenamiento" ? "entrenamiento" : "programa";
  const persona = texto(f, "persona") ? uuid(f, "persona") : null;
  const atras = persona ? `/admin/clientes/${persona}?v=entrenos` : clase === "programa" ? `${LISTA}?v=rutinas` : `${LISTA}?v=sesiones`;
  const nombre = texto(f, "nombre", 80);
  if (nombre.length < 2) volver(atras, "Ponle un nombre");
  const { data, error } = await db.from("rutinas").insert({ nombre, user_id: persona, clase, estado: "borrador" }).select("id").single();
  if (error) volver(atras, "No se ha podido crear");
  const { error: e2 } = await db.from("rutina_sesiones").insert({ rutina_id: data.id, orden: 1, nombre: clase === "programa" ? "Día 1" : nombre });
  if (e2) { await db.from("rutinas").delete().eq("id", data.id); volver(atras, "No se ha podido crear"); }
  await anotar(clase === "programa" ? "Creó una rutina" : "Creó una sesión", { persona, detalle: nombre });
  redirect(clase === "programa" ? `${LISTA}/${data.id}` : `${LISTA}/sesion/${data.id}`);
}

export async function duplicarRutina(f: FormData) {
  const q = await admin("Entrenamiento", "editar");
  const { db } = q;
  await exigirDuenoDe(q, "rutinas", uuid(f, "id"));
  const id = uuid(f, "id");
  const { data: r } = await db.from("rutinas").select("clase").eq("id", id).maybeSingle();
  const { error } = await db.rpc("duplicar_rutina", { p_rutina: id, p_user_destino: null, p_nombre: null });
  await anotar("Duplicó una rutina", { detalle: await nombreDe("rutinas", id), si: !error });
  volver(`${LISTA}?v=${r?.clase === "entrenamiento" ? "sesiones" : "rutinas"}`, error ? error.message : "Duplicada");
}

export async function eliminarRutina(f: FormData) {
  const q = await admin("Entrenamiento", "editar");
  const { db } = q;
  await exigirDuenoDe(q, "rutinas", uuid(f, "id"));
  const id = uuid(f, "id");
  const { data: r } = await db.from("rutinas").select("clase").eq("id", id).maybeSingle();
  const cual = await nombreDe("rutinas", id);
  const persona = await duenoDe("rutinas", id);
  const { error } = await db.from("rutinas").delete().eq("id", id);
  await anotar("Eliminó una rutina", { persona, detalle: cual, si: !error });
  volver(`${LISTA}?v=${r?.clase === "entrenamiento" ? "sesiones" : "rutinas"}`, error ? "No se puede eliminar: ya tiene entrenos hechos" : "Eliminada");
}

export async function publicar(f: FormData) {
  const q = await admin("Entrenamiento", "editar");
  const { db } = q;
  await exigirDuenoDe(q, "rutinas", uuid(f, "rutina"));
  const id = uuid(f, "rutina");
  const { error } = await db.rpc(f.has("quitar") ? "despublicar_rutina" : "publicar_rutina", { p_rutina: id });
  await anotar(f.has("quitar") ? "Dejó de publicar una rutina" : "Publicó una rutina", { persona: await duenoDe("rutinas", id), detalle: await nombreDe("rutinas", id), si: !error });
  volver(`${LISTA}/${id}`, error ? error.message : f.has("quitar") ? "Ya no la ve" : "Publicada: ya la ve");
}

// ---------- Editor de rutina o sesión (se guarda todo de una vez) ----------

type Res = { ok: true } | { ok: false; error: string };

export async function guardarPrograma(rutinaId: string, p: Programa): Promise<Res> {
  try { return await guardarProgramaInterno(rutinaId, p); } catch (e) { console.error("guardarPrograma", e); return { ok: false, error: "No se ha podido guardar." }; }
}

async function guardarProgramaInterno(rutinaId: string, p: Programa): Promise<Res> {
  const q = await admin("Entrenamiento", "editar");
  const { db } = q;
  if (UUID.test(rutinaId)) await exigirDuenoDe(q, "rutinas", rutinaId);
  if (!UUID.test(rutinaId)) return { ok: false, error: "Rutina no válida." };
  const nombre = String(p.nombre).trim();
  const nota = String(p.nota).trim();
  if (nombre.length < 2 || nombre.length > 80) return { ok: false, error: "El nombre debe tener entre 2 y 80 letras." };
  if (nota.length > 1000) return { ok: false, error: "La descripción puede tener como máximo 1000 letras." };
  const sesiones: Record<string, unknown>[] = [];
  const items: Record<string, unknown>[] = [];
  for (const [n, s] of p.sesiones.entries()) {
    const titulo = String(s.nombre).trim();
    if (!UUID.test(s.id) || titulo.length < 1 || titulo.length > 80) return { ok: false, error: "Cada sesión necesita un nombre." };
    if (s.nota.length > 1000) return { ok: false, error: `${titulo}: la descripción es demasiado larga.` };
    sesiones.push({ id: s.id, orden: n + 1, nombre: titulo, nota: s.nota.trim(), archivada: !!s.archivada, secciones: s.secciones ?? [] });
    let grupo = 0;
    for (const [k, i] of s.items.entries()) {
      if (!UUID.test(i.id) || !UUID.test(i.ejercicio_id)) return { ok: false, error: "Datos no válidos." };
      if (i.nota.length > 300) return { ok: false, error: `${titulo}: una nota de ejercicio pasa de 300 letras.` };
      if (i.video?.trim() && !/^https:\/\/\S{1,290}$/i.test(i.video.trim())) return { ok: false, error: `${titulo}, ejercicio ${k + 1}: el vídeo tiene que ser un enlace https://` };
      const series = limpiarSeries(i.series.map((x) => Object.fromEntries(Object.entries(x).filter(([c]) => i.columnas.includes(c)))));
      const obj = objetivosDe(series, i.descanso_seg);
      if (typeof obj === "string") return { ok: false, error: `${titulo}, ejercicio ${k + 1}: ${obj}` };
      const conAnterior = k > 0 && i.unido;
      const conSiguiente = !!s.items[k + 1]?.unido;
      if (!conAnterior && conSiguiente) grupo += 1;
      items.push({ ...obj, id: i.id, sesion_id: s.id, ejercicio_id: i.ejercicio_id, orden: k + 1, nota: i.nota.trim(), grupo: conAnterior || conSiguiente ? grupo : null, seccion: i.seccion, columnas: i.columnas.slice(0, 4), series_detalle: series });
    }
  }
  const { error } = await db.rpc("guardar_programa", { p_rutina: rutinaId, p: { nombre, nota, sesiones, items } });
  if (error) return { ok: false, error: "No se ha podido guardar. No se ha cambiado nada." };
  // Lo que el guardado de siempre no conoce: etiquetas y alternativas.
  const etq = (l: string[]) => [...new Set(l.map((x) => x.trim().slice(0, 40)).filter(Boolean))].slice(0, 12);
  await Promise.all([
    db.from("rutinas").update({ etiquetas: etq(p.etiquetas) }).eq("id", rutinaId),
    ...p.sesiones.map((s) => db.from("rutina_sesiones").update({ etiquetas: etq(s.etiquetas) }).eq("id", s.id)),
    ...p.sesiones.flatMap((s) => s.items.map((i) => db.from("rutina_items").update({ alternativas: i.alternativas.filter((a) => UUID.test(a) && a !== i.ejercicio_id), video_url: i.video?.trim() || null }).eq("id", i.id))),
  ]);
  revalidatePath("/rutina");
  revalidatePath(LISTA);
  await anotar("Guardó una rutina", { persona: await duenoDe("rutinas", rutinaId), detalle: nombre });
  return { ok: true };
}

// Una sesión de la biblioteca para meterla (como copia) en una rutina.
export async function traerSesion(id: string): Promise<Sesion | null> {
  const { db } = await admin("Entrenamiento");
  if (!UUID.test(id)) return null;
  return sesionDeBiblioteca(db, id);
}

export async function listaBiblioteca(): Promise<{ id: string; nombre: string; etiquetas: string[]; ejercicios: number }[]> {
  const { db } = await admin("Entrenamiento");
  const { data } = await db.from("rutinas").select("id, nombre, rutina_sesiones(etiquetas, rutina_items(id))").eq("clase", "entrenamiento").is("user_id", null).order("nombre");
  return ((data ?? []) as unknown as { id: string; nombre: string; rutina_sesiones: { etiquetas: string[] | null; rutina_items: unknown[] }[] }[]).map((r) => ({ id: r.id, nombre: r.nombre, etiquetas: r.rutina_sesiones[0]?.etiquetas ?? [], ejercicios: r.rutina_sesiones[0]?.rutina_items.length ?? 0 }));
}

// ---------- Ejercicios ----------

// Devuelve los nombres tal como ya existen; los que son nuevos se crean y quedan para siempre.
async function nombrados(tabla: "etiquetas_ejercicio" | "materiales", nombres: string[]) {
  const { db } = await admin("Entrenamiento", "editar");
  const { data } = await db.from(tabla).select("id, nombre");
  const todos = new Map((data ?? []).map((x) => [String(x.nombre).toLowerCase(), x as { id: string; nombre: string }]));
  const salida: { id: string; nombre: string }[] = [];
  for (const n of nombres.map((x) => x.trim().slice(0, 40)).filter(Boolean)) {
    let fila = todos.get(n.toLowerCase());
    if (!fila) {
      const r = await db.from(tabla).insert(tabla === "materiales" ? { nombre: n, nombre_en: n } : { nombre: n }).select("id, nombre").single();
      if (r.error) continue;
      fila = r.data;
      todos.set(n.toLowerCase(), fila);
    }
    if (!salida.some((x) => x.id === fila.id)) salida.push(fila);
  }
  return salida;
}

type Guardado = { ok: true; id: string; nombre: string; tipo: string; musculo: string; musculos: string[] } | { ok: false; error: string };

async function guardarEjercicioDatos(f: FormData): Promise<Guardado> {
  const { db } = await admin("Entrenamiento", "editar");
  const id = texto(f, "id") ? uuid(f, "id") : null;
  const nombre = texto(f, "nombre", 80);
  if (nombre.length < 2) return { ok: false, error: "Ponle un nombre" };
  const valido = (m: string) => MUSCULOS.some((x) => x.valor === m);
  const principal = texto(f, "principal");
  if (!valido(principal)) return { ok: false, error: "Elige al menos el músculo principal" };
  const video = texto(f, "video_url", 300);
  if (video && !/^https:\/\//i.test(video)) return { ok: false, error: "El vídeo tiene que ser un enlace https://" };
  const etiquetas = await nombrados("etiquetas_ejercicio", f.getAll("etiqueta").map(String));
  const dif = texto(f, "dificultad");
  const tipo = TIPOS.some((t) => t.valor === texto(f, "tipo")) ? texto(f, "tipo") : "repeticiones";
  const v = {
    nombre, nombre_en: null, descripcion: texto(f, "descripcion", 1000) || null, video_url: video || null,
    etiquetas: etiquetas.map((x) => x.nombre), tipo,
    dificultad: DIFICULTADES_NUEVAS.some((d) => d.valor === dif) ? dif : null,
    activo: true,
  };
  const r = id ? await db.from("ejercicios").update(v).eq("id", id).select("id").single() : await db.from("ejercicios").insert(v).select("id").single();
  if (r.error) return { ok: false, error: r.error.code === "23505" ? "Ya hay un ejercicio con ese nombre" : "No se ha podido guardar" };
  const secundarios = f.getAll("secundario").map(String).filter((m) => valido(m) && m !== principal).slice(0, 3);
  const materiales = await nombrados("materiales", f.getAll("material").map(String));
  const { error } = await db.rpc("guardar_relaciones_ejercicio", {
    p_ejercicio: r.data.id,
    p_musculos: [{ musculo: principal, rol: "principal" }, ...secundarios.map((m) => ({ musculo: m, rol: "secundario" }))],
    p_materiales: materiales.map((x) => x.id),
  });
  if (error) return { ok: false, error: "Guardado, pero los músculos no" };
  await anotar(id ? "Cambió un ejercicio" : "Creó un ejercicio", { detalle: nombre });
  return { ok: true, id: r.data.id, nombre, tipo, musculo: MUSCULOS.find((m) => m.valor === principal)?.es ?? "", musculos: [principal, ...secundarios] };
}

export async function guardarEjercicio(f: FormData) {
  const id = texto(f, "id") ? uuid(f, "id") : null;
  const r = await guardarEjercicioDatos(f);
  if (!r.ok) volver(id ? `${LISTA}/ejercicio/${id}` : `${LISTA}/ejercicio/nuevo`, r.error);
  volver(`${LISTA}?v=ejercicios`, "Guardado");
}

// Desde el popup de una sesión o rutina: guarda el ejercicio completo y se queda en la pantalla.
export async function crearEjercicioCompleto(f: FormData): Promise<Guardado> {
  return guardarEjercicioDatos(f);
}

export async function opcionesEjercicio(): Promise<{ etiquetas: string[]; materiales: string[] }> {
  const { db } = await admin("Entrenamiento");
  const [{ data: e }, { data: m }] = await Promise.all([db.from("etiquetas_ejercicio").select("nombre").order("nombre"), db.from("materiales").select("nombre").order("nombre")]);
  return { etiquetas: (e ?? []).map((x) => x.nombre), materiales: (m ?? []).map((x) => x.nombre) };
}

// Desde el panel de ejercicios de una sesión: crea uno con lo mínimo y se queda en la pantalla.
export async function crearEjercicioRapido(nombre: string, musculo: string, tipo: string): Promise<{ ok: true; id: string; nombre: string; tipo: string; musculo: string } | { ok: false; error: string }> {
  const { db } = await admin("Entrenamiento", "editar");
  const n = String(nombre).trim().slice(0, 80);
  if (n.length < 2) return { ok: false, error: "Ponle un nombre." };
  const m = MUSCULOS.find((x) => x.valor === musculo);
  if (!m) return { ok: false, error: "Elige el músculo principal." };
  const t = TIPOS.find((x) => x.valor === tipo)?.valor ?? "repeticiones";
  const r = await db.from("ejercicios").insert({ nombre: n, nombre_en: null, tipo: t, activo: true }).select("id").single();
  if (r.error) return { ok: false, error: r.error.code === "23505" ? "Ya hay un ejercicio con ese nombre." : "No se ha podido crear." };
  await db.rpc("guardar_relaciones_ejercicio", { p_ejercicio: r.data.id, p_musculos: [{ musculo: m.valor, rol: "principal" }], p_materiales: [] });
  await anotar("Creó un ejercicio", { detalle: n });
  return { ok: true, id: r.data.id, nombre: n, tipo: t, musculo: m.es };
}

export async function duplicarEjercicio(f: FormData) {
  const { db } = await admin("Entrenamiento", "editar");
  const id = uuid(f, "id");
  const { data: e } = await db.from("ejercicios").select("*").eq("id", id).single();
  if (!e) volver(`${LISTA}?v=ejercicios`, "No existe");
  const { id: _i, creado_en: _c, actualizado_en: _a, ...resto } = e!;
  let nombre = `${e!.nombre} (copia)`;
  for (let k = 2; k < 20; k++) {
    const r = await db.from("ejercicios").insert({ ...resto, nombre }).select("id").single();
    if (!r.error) {
      const [{ data: m }, { data: ma }] = await Promise.all([db.from("ejercicio_musculos").select("musculo, rol").eq("ejercicio_id", id), db.from("ejercicio_materiales").select("material_id").eq("ejercicio_id", id)]);
      await db.rpc("guardar_relaciones_ejercicio", { p_ejercicio: r.data.id, p_musculos: m ?? [], p_materiales: (ma ?? []).map((x) => x.material_id) });
      await anotar("Duplicó un ejercicio", { detalle: nombre });
      volver(`${LISTA}?v=ejercicios`, "Duplicado");
    }
    if (r.error.code !== "23505") break;
    nombre = `${e!.nombre} (copia ${k})`;
  }
  volver(`${LISTA}?v=ejercicios`, "No se ha podido duplicar");
}

export async function eliminarEjercicio(f: FormData) {
  const { db } = await admin("Entrenamiento", "editar");
  const id = uuid(f, "id");
  const { count } = await db.from("rutina_items").select("id", { count: "exact", head: true }).eq("ejercicio_id", id);
  if (count) volver(`${LISTA}?v=ejercicios`, `Está en ${count} ${count === 1 ? "sesión" : "sesiones"}: quítalo de ahí primero`);
  const cual = await nombreDe("ejercicios", id);
  const { error } = await db.from("ejercicios").delete().eq("id", id);
  await anotar("Eliminó un ejercicio", { detalle: cual, si: !error });
  volver(`${LISTA}?v=ejercicios`, error ? "No se puede eliminar: ya se ha usado en entrenos" : "Eliminado");
}

"use server";

import { revalidatePath } from "next/cache";
import { admin } from "@/lib/yo";
import { anotar } from "@/lib/historial";
import { texto, uuid, volver } from "@/lib/volver";
import { CONDICIONES, OPERADORES, type Accion, type Condicion } from "@/lib/reglasCatalogo";
import { FIJAS } from "./fijas";

const BASE = "/admin/automatizaciones";
// Solo administración.
async function puerta() {
  const q = await admin("Automatizaciones", "editar");
  return q;
}

export async function activar(f: FormData) {
  const { db } = await puerta();
  const activa = texto(f, "activa") === "si";
  const fija = texto(f, "fija");
  const { error } = fija && FIJAS[fija]
    ? await db.from("automatizaciones").update({ activa }).eq("clave", fija)
    : await db.from("reglas_automaticas").update({ activa }).eq("id", uuid(f, "id"));
  await anotar(activa ? "Encendió una automatización" : "Apagó una automatización", { si: !error });
  revalidatePath(BASE);
}

const corto = (x: unknown, n: number) => String(x ?? "").trim().slice(0, n);

// Solo se guarda lo que el catálogo entiende.
function leerCondiciones(json: string): Condicion[] | null {
  const lista = JSON.parse(json) as Condicion[];
  if (!Array.isArray(lista) || !lista.length || lista.length > 10) return null;
  const salida: Condicion[] = [];
  for (const c of lista) {
    const t = CONDICIONES.find((x) => x.clave === c.tipo);
    if (!t || !OPERADORES[t.clase].some((o) => o.valor === c.operador)) return null;
    const valor = corto(c.valor, 60);
    if (t.clase !== "evento" && c.operador !== "vacio" && valor === "") return null;
    if (c.operador === "entre" && corto(c.valor2, 60) === "") return null;
    salida.push({ tipo: c.tipo, operador: c.operador, valor, ...(c.operador === "entre" ? { valor2: corto(c.valor2, 60) } : {}) });
  }
  return salida;
}

function leerAcciones(json: string): Accion[] | null {
  const lista = JSON.parse(json) as Record<string, unknown>[];
  if (!Array.isArray(lista) || !lista.length || lista.length > 10) return null;
  const salida: Accion[] = [];
  for (const a of lista) {
    if (a.tipo === "app") {
      if (!corto(a.titulo, 120)) return null;
      salida.push({ tipo: "app", titulo: corto(a.titulo, 120), texto: corto(a.texto, 300) });
    } else if (a.tipo === "correo") {
      if (!corto(a.asunto, 150) || !corto(a.mensaje, 4000)) return null;
      salida.push({ tipo: "correo", asunto: corto(a.asunto, 150), mensaje: corto(a.mensaje, 4000) });
    } else if (a.tipo === "clases") {
      const n = Math.round(Number(a.cantidad));
      if (!(n >= 1 && n <= 20)) return null;
      salida.push({ tipo: "clases", cantidad: n, servicio: a.servicio === "individual" ? "individual" : "grupal" });
    } else if (a.tipo === "tarea") {
      if (!corto(a.texto, 500)) return null;
      salida.push({ tipo: "tarea", texto: corto(a.texto, 500) });
    } else return null;
  }
  return salida;
}

export async function guardarRegla(_: string, f: FormData): Promise<string> {
  const { db } = await puerta();
  const nombre = texto(f, "nombre", 80);
  if (nombre.length < 2) return "Ponle un nombre";
  let condiciones: Condicion[] | null = null;
  let acciones: Accion[] | null = null;
  try {
    condiciones = leerCondiciones(String(f.get("condiciones")));
    acciones = leerAcciones(String(f.get("acciones")));
  } catch {
    return "No se ha podido leer el formulario";
  }
  if (!condiciones) return "Revisa los disparadores: falta algún valor";
  if (!acciones) return "Revisa las consecuencias: falta el título o el texto";
  const fila = { nombre, descripcion: texto(f, "descripcion", 300) || null, activa: f.get("activa") === "on", cada_vez: texto(f, "cada") === "si", condiciones, acciones, actualizado_en: new Date().toISOString() };
  const id = texto(f, "id");
  const { error } = id ? await db.from("reglas_automaticas").update(fila).eq("id", uuid(f, "id")) : await db.from("reglas_automaticas").insert(fila);
  await anotar("Guardó una automatización", { detalle: nombre, si: !error });
  if (error) return "No se ha podido guardar";
  volver(BASE, "Guardada");
}

export async function borrarRegla(f: FormData) {
  const { db } = await puerta();
  const { error } = await db.from("reglas_automaticas").delete().eq("id", uuid(f, "id"));
  await anotar("Borró una automatización", { si: !error });
  volver(BASE, error ? "No se ha podido borrar" : "Borrada");
}

export async function guardarFija(f: FormData) {
  const { db } = await puerta();
  const clave = texto(f, "fija");
  if (!FIJAS[clave]) volver(BASE, "No existe");
  const dias = Math.round(Number(texto(f, "dias")));
  const titulo = texto(f, "asunto", 150);
  const cuerpo = texto(f, "mensaje", 4000);
  if (!titulo || !cuerpo) volver(`${BASE}/fija/${clave}`, "Falta el título o el texto");
  const { error } = await db.from("automatizaciones").update({
    activa: f.get("activa") === "on", asunto_es: titulo, mensaje_es: cuerpo, canal_app: f.get("canal_app") === "on", canal_correo: f.get("canal_correo") === "on",
    ...(dias >= 1 && dias <= 60 ? { dias } : {}),
  }).eq("clave", clave);
  await anotar("Guardó una automatización", { detalle: FIJAS[clave].nombre, si: !error });
  volver(BASE, error ? "No se ha podido guardar" : "Guardada");
}

export async function tareaHecha(f: FormData) {
  const { db } = await puerta();
  await db.from("reglas_tareas").update({ estado: "hecha" }).eq("id", uuid(f, "id"));
  volver(BASE + "?v=historial", "Hecha");
}

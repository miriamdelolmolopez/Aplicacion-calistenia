"use server";

import { anotar, nombreDe } from "@/lib/historial";
import { admin } from "@/lib/yo";
import { entero, texto, volver } from "@/lib/volver";

const AQUI = "/admin/pagos/formas";
const clave = (n: string) => n.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30);

export async function guardarForma(f: FormData) {
  const { db } = await admin("Tarifas", "editar");
  const nombre = texto(f, "nombre", 40);
  if (nombre.length < 2) volver(AQUI, "Pon un nombre");
  const orden = entero(f, "orden", 0, 999) ?? 99;
  const existente = texto(f, "clave");
  if (existente) await db.from("formas_pago").update({ nombre, orden, activa: f.has("activa") }).eq("clave", existente);
  else {
    const c = clave(nombre);
    if (!c) volver(AQUI, "Nombre no válido");
    const { error } = await db.from("formas_pago").insert({ clave: c, nombre, orden, activa: true });
    if (error) volver(AQUI, error.code === "23505" ? "Ya existe una forma con ese nombre" : "No se ha podido guardar");
  }
  await anotar("Guardó una forma de pago", { detalle: nombre });
  volver(AQUI, "Guardado");
}

export async function borrarForma(f: FormData) {
  const { db } = await admin("Tarifas", "editar");
  const c = texto(f, "clave");
  const { count } = await db.from("pagos").select("id", { count: "exact", head: true }).eq("metodo", c);
  if (count) volver(AQUI, "Ya se ha usado en algún pago: desactívala en lugar de eliminarla");
  const cual = await nombreDe("formas_pago", c, "nombre", "clave");
  await db.from("formas_pago").delete().eq("clave", c);
  await anotar("Eliminó una forma de pago", { detalle: cual });
  volver(AQUI, "Eliminada");
}

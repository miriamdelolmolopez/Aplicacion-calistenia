"use server";

import { anotar, nombreDe } from "@/lib/historial";
import { admin } from "@/lib/yo";
import { texto, volver } from "@/lib/volver";

const AQUI = "/admin/tarifas/servicios";
const clave = (n: string) => n.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40);

export async function guardarServicio(f: FormData) {
  const { db } = await admin("Tarifas", "editar");
  const k = texto(f, "clave");
  const nombre = texto(f, "nombre", 80);
  const vuelta = AQUI + "/" + (k || "nuevo");
  if (nombre.length < 2) volver(vuelta, "Ponle un nombre");
  if (k) {
    const { error } = await db.from("tipos_servicio").update({ nombre, activo: f.has("activo"), orden: Number(texto(f, "orden")) || 0 }).eq("clave", k);
    if (error) volver(vuelta, "No se ha podido guardar");
  } else {
    const nueva = clave(nombre) || "servicio";
    const { count } = await db.from("tipos_servicio").select("clave", { count: "exact", head: true });
    const { error } = await db.from("tipos_servicio").insert({ clave: nueva, nombre, orden: (count ?? 0) + 1 });
    if (error) volver(vuelta, error.code === "23505" ? "Ya hay uno con ese nombre" : "No se ha podido crear");
  }
  await anotar("Guardó un tipo de servicio", { detalle: nombre });
  volver(AQUI, "Guardado");
}

export async function borrarServicio(f: FormData) {
  const { db } = await admin("Tarifas", "editar");
  const k = texto(f, "clave");
  const { count } = await db.from("tipos_clase").select("id", { count: "exact", head: true }).eq("servicio_tipo", k);
  if (count) volver(AQUI + "/" + k, `Hay ${count} tipo(s) de reserva con este servicio: cámbialos antes de eliminarlo`);
  const cual = await nombreDe("tipos_servicio", k, "nombre", "clave");
  const { error } = await db.from("tipos_servicio").delete().eq("clave", k);
  await anotar("Eliminó un tipo de servicio", { detalle: cual, si: !error });
  volver(AQUI, error ? "No se ha podido eliminar" : "Eliminado");
}

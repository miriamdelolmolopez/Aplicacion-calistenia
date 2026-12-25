"use server";

import { redirect } from "next/navigation";
import { admin } from "@/lib/yo";
import { anotar } from "@/lib/historial";
import { generarCodigo } from "@/lib/pruebaLink";
import { texto, uuid, volver } from "@/lib/volver";

const AQUI = "/admin/tarifas/enlaces";

export async function guardarEnlace(f: FormData) {
  const { db } = await admin("Tarifas", "editar");
  const id = texto(f, "id") ? uuid(f, "id") : null;
  const vuelta = `${AQUI}/${id ?? "nuevo"}`;
  const nombre = texto(f, "nombre", 80);
  if (nombre.length < 2) volver(vuelta, "Ponle un nombre");
  const tarifa = uuid(f, "tarifa");
  const { data: t } = await db.from("tipos_bono").select("id").eq("id", tarifa).eq("activo", true).eq("precio_centimos", 0).maybeSingle();
  if (!t) volver(vuelta, "Elige una tarifa gratuita");
  const v = { nombre, descripcion: texto(f, "descripcion", 300) || null, tarifa_id: tarifa, activo: f.has("activo") };
  const { data, error } = id
    ? await db.from("enlaces_prueba").update(v).eq("id", id).select("id").single()
    : await db.from("enlaces_prueba").insert({ ...v, codigo: generarCodigo() }).select("id").single();
  if (error) volver(vuelta, "No se ha podido guardar");
  await anotar(id ? "Cambió un enlace de prueba" : "Creó un enlace de prueba", { detalle: nombre });
  redirect(`${AQUI}/${data!.id}?m=${encodeURIComponent("Guardado")}`);
}

export async function borrarEnlace(f: FormData) {
  const { db } = await admin("Tarifas", "editar");
  const id = uuid(f, "id");
  // Con usos no se borra (la base lo impide): así no se pierde el historial.
  const { error } = await db.from("enlaces_prueba").delete().eq("id", id);
  if (error) volver(`${AQUI}/${id}`, "Ya se ha usado: apágalo para conservar el historial");
  await anotar("Eliminó un enlace de prueba", {});
  volver(AQUI, "Eliminado");
}

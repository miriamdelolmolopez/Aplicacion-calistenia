"use server";

import { anotar } from "@/lib/historial";
import { admin } from "@/lib/yo";
import { texto, volver } from "@/lib/volver";
import { CLAVES_NEGOCIO } from "@/lib/titular";

// Si cualquiera puede crearse una cuenta.
export async function accesos(f: FormData) {
  const { db } = await admin();
  const valor = texto(f, "que") === "registro_si" ? "true" : "false";
  const { error } = await db.from("ajustes").upsert({ clave: "registro_abierto", valor, actualizado_en: new Date().toISOString() }, { onConflict: "clave" });
  await anotar("Cambió los ajustes de acceso", { si: !error });
  volver("/admin/perfil/seguridad", error ? "No se ha podido guardar" : "Guardado");
}

// Datos del negocio que salen en las facturas.
export async function guardarNegocio(f: FormData) {
  const { db } = await admin();
  const ahora = new Date().toISOString();
  const filas = CLAVES_NEGOCIO.map((c) => ({ clave: "negocio_" + c, valor: texto(f, c, c === "direccion" ? 200 : 120), actualizado_en: ahora }));
  if (filas.some((x) => (x.clave === "negocio_nombre" || x.clave === "negocio_nif") && x.valor.length < 2)) volver("/admin/perfil/negocio", "Pon al menos el nombre y el NIF");
  const { error } = await db.from("ajustes").upsert(filas, { onConflict: "clave" });
  await anotar("Cambió los datos del negocio", { si: !error });
  volver("/admin/perfil/negocio", error ? "No se ha podido guardar" : "Guardado. Las facturas nuevas llevarán estos datos.");
}

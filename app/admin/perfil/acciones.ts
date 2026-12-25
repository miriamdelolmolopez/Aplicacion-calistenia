"use server";

import { anotar } from "@/lib/historial";
import { admin } from "@/lib/yo";
import { texto, volver } from "@/lib/volver";
import { generarCodigo, estadoLinkPrueba } from "@/lib/pruebaLink";
import { CLAVES_NEGOCIO } from "@/lib/titular";

// Enlace de la clase de prueba gratis y si cualquiera puede crearse una cuenta.
export async function accesos(f: FormData) {
  const { db } = await admin();
  const que = texto(f, "que");
  const vuelta = que.startsWith("registro") ? "/admin/perfil/seguridad" : "/admin/perfil/prueba";
  const ahora = new Date().toISOString();
  const filas =
    que === "prueba_si" ? [["prueba_activa", "true"], ...((await estadoLinkPrueba()).codigo ? [] : [["prueba_codigo", generarCodigo()]])]
    : que === "prueba_no" ? [["prueba_activa", "false"]]
    : que === "codigo" ? [["prueba_codigo", generarCodigo()]]
    : que === "registro_si" ? [["registro_abierto", "true"]]
    : [["registro_abierto", "false"]];
  const { error } = await db.from("ajustes").upsert(filas.map(([clave, valor]) => ({ clave, valor, actualizado_en: ahora })), { onConflict: "clave" });
  await anotar("Cambió los ajustes de acceso", { si: !error });
  volver(vuelta, error ? "No se ha podido guardar" : "Guardado");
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

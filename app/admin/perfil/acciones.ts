"use server";

import { anotar } from "@/lib/historial";
import { admin } from "@/lib/yo";
import { texto, volver } from "@/lib/volver";
import { generarCodigo, estadoLinkPrueba } from "@/lib/pruebaLink";
import { CLAVES_NEGOCIO } from "@/lib/titular";
import { SERVICIOS_PRUEBA } from "@/lib/prueba";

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

// Qué incluye la prueba gratis.
export async function guardarPrueba(f: FormData) {
  const { db } = await admin();
  const ahora = new Date().toISOString();
  const n = (k: string, max: number) => { const x = Math.round(Number(texto(f, k))); return x >= 1 && x <= max ? String(x) : ""; };
  const creditos = n("creditos", 100);
  const dias = n("dias", 365);
  const servicios = f.getAll("servicio").map(String).filter((x) => SERVICIOS_PRUEBA.some(([k]) => k === x));
  if (servicios.length && !creditos && !dias) volver("/admin/perfil/prueba", "Pon los créditos o los días");
  const filas = [["prueba_creditos", creditos], ["prueba_dias", dias], ["prueba_servicios", servicios.join(",")]].map(([clave, valor]) => ({ clave, valor, actualizado_en: ahora }));
  const { error } = await db.from("ajustes").upsert(filas, { onConflict: "clave" });
  await anotar("Cambió la prueba gratis", { si: !error });
  volver("/admin/perfil/prueba", error ? "No se ha podido guardar" : "Guardado");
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

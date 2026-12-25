"use server";

import { anotar, nombreDe } from "@/lib/historial";
import { admin } from "@/lib/yo";
import { entero, texto, uuid, volver } from "@/lib/volver";

const AQUI = "/admin/pagos/descuentos";

export async function guardarDescuento(f: FormData) {
  const { db } = await admin("Tarifas", "editar");
  const id = texto(f, "id") ? uuid(f, "id") : null;
  const nombre = texto(f, "nombre", 60);
  const tipo = texto(f, "tipo") === "importe" ? "importe" : "porcentaje";
  const valor = Number(texto(f, "valor").replace(",", "."));
  if (nombre.length < 2 || !Number.isFinite(valor) || valor <= 0 || (tipo === "porcentaje" && valor > 100)) volver(AQUI, "Revisa el nombre y el valor");
  const caduca = texto(f, "caduca_en");
  const v = { nombre, tipo, valor: tipo === "importe" ? Math.round(valor * 100) : valor, activo: f.has("activo"), caduca_en: /^\d{4}-\d{2}-\d{2}$/.test(caduca) ? caduca : null, usos_max: entero(f, "usos_max", 1, 100000) ?? null };
  const { error } = id ? await db.from("descuentos").update(v).eq("id", id) : await db.from("descuentos").insert(v);
  await anotar(id ? "Cambió un descuento" : "Creó un descuento", { detalle: nombre, si: !error });
  volver(AQUI, error ? "No se ha podido guardar" : "Guardado");
}

export async function borrarDescuento(f: FormData) {
  const { db } = await admin("Tarifas", "editar");
  const id = uuid(f, "id");
  const { count } = await db.from("pagos").select("id", { count: "exact", head: true }).eq("descuento_id", id);
  if (count) volver(AQUI, "Ya se ha usado: solo se puede desactivar");
  const cual = await nombreDe("descuentos", id);
  await db.from("descuentos").delete().eq("id", id);
  await anotar("Eliminó un descuento", { detalle: cual });
  volver(AQUI, "Eliminado");
}

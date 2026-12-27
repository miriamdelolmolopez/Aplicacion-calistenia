import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export async function tarifasActivas() {
  const { data } = await createAdminClient().from("tipos_bono").select("id, nombre, precio_centimos, validez_dias, modalidad, servicio, servicio2, facturacion").eq("activo", true).order("orden");
  return (data ?? []).map((t) => ({ id: t.id as string, nombre: t.nombre as string, precio: t.precio_centimos as number, dias: t.validez_dias as number, fijo: t.modalidad === "fijo", online: t.servicio === "online" && !t.servicio2, facturacion: t.facturacion as string | null }));
}

export async function ubicacionesActivas() {
  const { data } = await createAdminClient().from("centros").select("id, nombre").eq("activo", true).order("nombre");
  return (data ?? []).map((u) => ({ id: u.id as string, nombre: u.nombre as string }));
}

// Descuentos que se pueden aplicar ahora mismo al registrar un pago.
export async function descuentosActivos() {
  const hoy = new Date().toISOString().slice(0, 10);
  const { data } = await createAdminClient().from("descuentos").select("id, nombre, caduca_en").eq("activo", true).order("nombre");
  return (data ?? []).filter((d) => !d.caduca_en || d.caduca_en >= hoy).map((d) => ({ id: d.id as string, nombre: d.nombre as string }));
}

"use server";

import { anotar, nombreDe } from "@/lib/historial";
import { admin } from "@/lib/yo";
import { uuid, volver } from "@/lib/volver";

// Elimina una tarifa; si ya la tiene alguien, solo se apaga (se conservan sus pagos).
export async function borrarTarifa(f: FormData) {
  const { db } = await admin("Tarifas", "editar");
  const id = uuid(f, "id");
  const cual = await nombreDe("tipos_bono", id);
  const { count } = await db.from("bonos").select("id", { count: "exact", head: true }).eq("tipo_bono_id", id);
  if (!count) {
    const { error } = await db.from("tipos_bono").delete().eq("id", id);
    if (!error) await anotar("Eliminó una tarifa", { detalle: cual });
    if (!error) volver("/admin/tarifas", "Eliminada");
  }
  await db.from("tipos_bono").update({ activo: false }).eq("id", id);
  await anotar("Apagó una tarifa", { detalle: cual });
  volver("/admin/tarifas", "Ya la tiene alguien: queda apagada, no se elimina");
}

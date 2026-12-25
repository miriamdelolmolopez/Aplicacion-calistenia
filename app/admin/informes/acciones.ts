"use server";

import { revalidatePath } from "next/cache";
import { admin } from "@/lib/yo";
import { texto, uuid } from "@/lib/volver";

export async function avisar(f: FormData) {
  const { db } = await admin("Informes", "editar");
  const fila = { user_id: uuid(f, "persona"), motivo: texto(f, "motivo", 60) };
  if (f.has("quitar")) await db.from("avisados").delete().match(fila);
  else await db.from("avisados").upsert(fila);
  revalidatePath("/admin/informes");
}

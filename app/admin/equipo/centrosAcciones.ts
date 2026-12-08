"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Estado } from "../acciones";

const texto = (f: FormData, k: string, max = 80) => String(f.get(k) ?? "").trim().slice(0, max);
const UUID = /^[0-9a-f-]{36}$/i;
const ids = (f: FormData, k: string) => f.getAll(k).map(String).filter((x) => UUID.test(x)).slice(0, 500);
const fallo = (codigo: string | undefined, otro: string) => (codigo === "PGRST204" || codigo === "PGRST205" ? "Falta ejecutar los archivos 141 a 144 en Supabase." : otro);

function refrescar() {
  revalidatePath("/admin/equipo");
  revalidatePath("/admin/equipo/centros");
  revalidatePath("/admin/usuarios");
}

// Crea un centro o guarda los cambios de uno que ya existe.
export async function guardarCentro(_previo: Estado, formData: FormData): Promise<Estado> {
  const { user } = await requireAdmin("equipo");
  const id = texto(formData, "id");
  const nombre = texto(formData, "nombre", 200);
  if (nombre.length < 1 || nombre.length > 80) return { error: "Escribe el nombre de la ubicación." };
  const email = texto(formData, "email", 160);
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return { error: "El correo de contacto no es válido." };
  const tipo = formData.get("tipo") === "online" ? "online" : "presencial";
  const lugar = (k: string, max?: number) => (tipo === "presencial" ? texto(formData, k, max) : "");
  const datos = {
    nombre,
    tipo,
    email,
    telefono: texto(formData, "telefono", 30),
    direccion: lugar("direccion", 200),
    poblacion: lugar("poblacion"),
    codigo_postal: lugar("codigo_postal", 12),
    provincia: lugar("provincia"),
    pais: lugar("pais"),
    tipos_clase: ids(formData, "tipos_clase"),
  };
  const admin = createAdminClient();
  const consulta = id
    ? admin.from("centros").update(datos).eq("id", id).eq("creado_por", user.id).select("id").maybeSingle()
    : admin.from("centros").insert({ ...datos, creado_por: user.id }).select("id").single();
  const { data, error } = await consulta;
  if (error || !data) return { error: fallo(error?.code, "No se ha podido guardar.") };

  // Solo personas de tu propio equipo.
  const pedidos = ids(formData, "miembros");
  const { data: mios } = await admin.from("equipo_miembros").select("id").eq("creado_por", user.id).in("id", pedidos);
  await admin.from("centro_miembros").delete().eq("centro_id", data.id);
  if (mios?.length) {
    const { error: alUnir } = await admin.from("centro_miembros").insert(mios.map((m) => ({ centro_id: data.id, miembro_id: m.id })));
    if (alUnir) return { error: "La ubicación se ha guardado, pero no su equipo." };
  }
  refrescar();
  return { mensaje: id ? "Guardado." : "Ubicación creada." };
}

export async function activarCentro(id: string, activo: boolean): Promise<Estado> {
  const { user } = await requireAdmin("equipo");
  const { error } = await createAdminClient().from("centros").update({ activo }).eq("id", id).eq("creado_por", user.id);
  if (error) return { error: fallo(error.code, "No se ha podido cambiar.") };
  refrescar();
  return {};
}

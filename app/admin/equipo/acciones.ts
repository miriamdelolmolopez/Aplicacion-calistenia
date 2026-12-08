"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { invitar } from "@/lib/registro";
import { enviarCorreo } from "@/lib/email";
import { correoInvitacion } from "@/lib/plantillas-email";
import { headers } from "next/headers";
import type { Estado } from "../acciones";
import { esFijo, limpiarPermisos } from "./permisos";

const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const UUID = /^[0-9a-f-]{36}$/i;
const fallo = (codigo: string | undefined, otro: string) => (codigo === "PGRST204" || codigo === "PGRST205" ? "Falta ejecutar los archivos 140 a 144 en Supabase." : otro);

function leerJson(valor: string): unknown {
  try {
    return JSON.parse(valor);
  } catch {
    return null;
  }
}

function refrescar() {
  revalidatePath("/admin/equipo");
  revalidatePath("/admin/equipo/roles");
  revalidatePath("/admin/equipo/centros");
}

export async function crearRol(_previo: Estado, formData: FormData): Promise<Estado> {
  const { user } = await requireAdmin("equipo");
  const nombre = texto(formData, "nombre");
  if (nombre.length < 1 || nombre.length > 60) return { error: "El nombre debe tener entre 1 y 60 letras." };
  const datos = { nombre, descripcion: texto(formData, "descripcion").slice(0, 200), permisos: limpiarPermisos(leerJson(texto(formData, "permisos"))) };
  const id = texto(formData, "id");
  if (id) {
    const { data: actual } = await createAdminClient().from("equipo_roles").select("permisos").eq("id", id).eq("creado_por", user.id).maybeSingle();
    if (!actual || esFijo(actual.permisos)) return { error: "El rol Administrador no se puede cambiar." };
  }
  const tabla = createAdminClient().from("equipo_roles");
  const { error } = id ? await tabla.update(datos).eq("id", id).eq("creado_por", user.id) : await tabla.insert({ ...datos, creado_por: user.id });
  if (error) return { error: fallo(error.code, "No se ha podido guardar.") };
  refrescar();
  return { mensaje: id ? "Guardado." : "Rol creado." };
}

export async function duplicarRol(id: string): Promise<Estado> {
  const { user } = await requireAdmin("equipo");
  const admin = createAdminClient();
  const { data: rol } = await admin.from("equipo_roles").select("*").eq("id", id).eq("creado_por", user.id).maybeSingle();
  if (!rol) return { error: "No se ha encontrado el rol." };
  const { error } = await admin.from("equipo_roles").insert({ creado_por: user.id, nombre: `${rol.nombre} (copia)`.slice(0, 60), descripcion: rol.descripcion ?? "", permisos: limpiarPermisos(rol.permisos) });
  if (error) return { error: fallo(error.code, "No se ha podido duplicar.") };
  refrescar();
  return {};
}

// Un rol con personas asignadas no se puede eliminar.
export async function borrarRol(id: string): Promise<Estado> {
  const { user } = await requireAdmin("equipo");
  const admin = createAdminClient();
  const { data: rol } = await admin.from("equipo_roles").select("permisos").eq("id", id).eq("creado_por", user.id).maybeSingle();
  if (!rol || esFijo(rol.permisos)) return { error: "El rol Administrador no se puede eliminar." };
  const { count, error: alContar } = await admin.from("equipo_miembros").select("id", { count: "exact", head: true }).eq("creado_por", user.id).eq("rol_id", id);
  if (alContar) return { error: "No se ha podido comprobar quién tiene este rol." };
  if (count) return { error: `No se puede eliminar: lo tienen ${count} ${count === 1 ? "persona" : "personas"}. Cámbiales antes el rol.` };
  const { error } = await admin.from("equipo_roles").delete().eq("id", id).eq("creado_por", user.id);
  if (error) return { error: "No se ha podido eliminar." };
  refrescar();
  return {};
}

export async function crearMiembro(_previo: Estado, formData: FormData): Promise<Estado> {
  const { user } = await requireAdmin("equipo");
  const nombre = texto(formData, "nombre");
  const email = texto(formData, "email").toLowerCase();
  const rol = texto(formData, "rol_id");
  const accesos = texto(formData, "accesos");
  if (nombre.length < 1 || nombre.length > 80) return { error: "Escribe el nombre." };
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 160) return { error: "Escribe un correo válido." };

  const admin = createAdminClient();
  // El rol tiene que ser uno de los tuyos.
  let rolId: string | null = null;
  if (UUID.test(rol)) {
    const { data } = await admin.from("equipo_roles").select("id").eq("id", rol).eq("creado_por", user.id).maybeSingle();
    rolId = data?.id ?? null;
  }
  const id = texto(formData, "id");
  const todos = formData.get("todos_clientes") === "on";
  const datos = {
    nombre,
    email,
    telefono: texto(formData, "telefono").slice(0, 30),
    rol_id: rolId,
    accesos: accesos ? limpiarPermisos(leerJson(accesos)) : null,
    todos_clientes: todos,
    clientes: todos ? [] : formData.getAll("clientes").map(String).filter((c) => UUID.test(c)).slice(0, 2000),
  };
  const { data: creado, error } = id
    ? await admin.from("equipo_miembros").update(datos).eq("id", id).eq("creado_por", user.id).select("id").single()
    : await admin.from("equipo_miembros").insert({ ...datos, creado_por: user.id }).select("id").single();
  if (error) return { error: error.code === "23505" ? "Ya hay un miembro con ese correo." : fallo(error.code, "No se ha podido guardar.") };
  const centros = formData.getAll("centros").map(String).filter((c) => UUID.test(c));
  if (creado && id) await admin.from("centro_miembros").delete().eq("miembro_id", creado.id);
  if (creado && centros.length) {
    const { data: mios } = await admin.from("centros").select("id").eq("creado_por", user.id).in("id", centros);
    if (mios?.length) await admin.from("centro_miembros").insert(mios.map((c) => ({ centro_id: c.id, miembro_id: creado.id })));
  }
  // «Da clases»: la persona sale como coach al elegir quién da cada clase. Si no tiene cuenta, se le crea y se le invita.
  const daClases = formData.get("da_clases") === "on";
  const { data: perfil } = await admin.from("profiles").select("id, rol, es_coach").ilike("email", email).maybeSingle();
  let aviso = "";
  let enlace: string | undefined;
  if (daClases) {
    if (perfil) {
      if (!perfil.es_coach) await admin.from("profiles").update({ es_coach: true }).eq("id", perfil.id);
    } else {
      const { data: nuevo, error: falloNuevo } = await invitar(email);
      if (falloNuevo || !nuevo.user) {
        aviso = " La ficha está guardada, pero no se ha podido crear su cuenta: inténtalo de nuevo.";
      } else {
        await admin.from("profiles").update({ rol: "coach", es_coach: true, nombre }).eq("id", nuevo.user.id);
        const ruta = `/auth/confirmar?token_hash=${nuevo.properties.hashed_token}&type=invite`;
        const enviado = await enviarCorreo(correoInvitacion({ para: email, alumno: false, ruta, idioma: "es" }));
        const h = await headers();
        const host = h.get("host") ?? "localhost:3000";
        const protocolo = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
        enlace = `${protocolo}://${host}${ruta}`;
        aviso = enviado ? " Cuenta de entrenador/a creada y correo enviado para elegir su contraseña. También puedes mandarle este enlace por WhatsApp:" : " Cuenta de entrenador/a creada. No se pudo enviar el correo: mándale este enlace por WhatsApp:";
      }
    }
  } else if (perfil?.es_coach && perfil.rol !== "admin") {
    await admin.from("profiles").update({ es_coach: false }).eq("id", perfil.id);
  }
  revalidatePath("/admin/horario");
  revalidatePath("/admin/horarios");
  refrescar();
  return { mensaje: (id ? "Guardado." : "Miembro añadido.") + aviso, ...(enlace ? { enlace } : {}) };
}

export async function activarMiembro(id: string, activo: boolean): Promise<Estado> {
  const { user } = await requireAdmin("equipo");
  const { error } = await createAdminClient().from("equipo_miembros").update({ activo }).eq("id", id).eq("creado_por", user.id);
  if (error) return { error: fallo(error.code, "No se ha podido cambiar.") };
  refrescar();
  return {};
}

// Añade un cliente a una persona del equipo (solo de las ubicaciones en las que trabaja).
export async function anadirCliente(miembroId: string, clienteId: string): Promise<Estado> {
  const { user } = await requireAdmin("equipo");
  if (!UUID.test(miembroId) || !UUID.test(clienteId)) return { error: "No se puede." };
  const admin = createAdminClient();
  const [{ data: miembro }, { data: enlaces }, { data: donde }] = await Promise.all([
    admin.from("equipo_miembros").select("clientes").eq("id", miembroId).eq("creado_por", user.id).maybeSingle(),
    admin.from("centro_miembros").select("centro_id").eq("miembro_id", miembroId),
    admin.from("cliente_centros").select("todos, centros").eq("user_id", clienteId).maybeSingle(),
  ]);
  if (!miembro) return { error: "No se ha encontrado a esa persona." };
  const suyas = (enlaces ?? []).map((x) => x.centro_id as string);
  if (!suyas.length || !(donde?.todos || (donde?.centros as string[] | undefined)?.some((c) => suyas.includes(c)))) return { error: "Ese cliente no está en sus ubicaciones." };
  const clientes = [...new Set([...((miembro.clientes as string[] | null) ?? []), clienteId])];
  const { error } = await admin.from("equipo_miembros").update({ clientes }).eq("id", miembroId).eq("creado_por", user.id);
  if (error) return { error: "No se ha podido añadir." };
  refrescar();
  return {};
}

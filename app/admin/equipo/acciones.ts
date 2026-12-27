"use server";

import { anotar, nombreDe } from "@/lib/historial";
import { revalidatePath } from "next/cache";
import { admin } from "@/lib/yo";
import { texto, uuid, volver } from "@/lib/volver";
import { invitar } from "@/lib/registro";
import { enviarCorreo } from "@/lib/email";
import { correoInvitacion } from "@/lib/plantillas-email";
import { colorDe, combinar, esFijo, limpiarPermisos, SECCIONES, type Permisos } from "./permisos";

const AQUI = "/admin/equipo";
const refrescar = () => { revalidatePath("/admin/equipo", "layout"); revalidatePath("/admin/reservas"); };
const uuids = (f: FormData, k: string) => f.getAll(k).map(String).filter((x) => /^[0-9a-f-]{36}$/i.test(x));

const daClases = (roles: { id: unknown; nombre: unknown }[], suyos: string[]) => roles.some((r) => suyos.includes(r.id as string) && /^entrenador/i.test(String(r.nombre)));

// ---- Roles ----
export async function guardarRol(f: FormData) {
  const { db, duenaId: yo } = await admin();
  const id = texto(f, "id") ? uuid(f, "id") : null;
  const vuelta = AQUI + "/roles/" + (id ?? "nuevo");
  const nombre = texto(f, "nombre", 60);
  if (!nombre && !f.has("solo_color")) volver(vuelta, "Ponle un nombre");
  const permisos = limpiarPermisos({ ...leerMatriz(f), _clientes: f.has("solo_asignados") ? "asignados" : "todos", _color: texto(f, "color", 7) });
  const v = { nombre, descripcion: texto(f, "descripcion", 200), permisos };
  if (id) {
    const { data: actual } = await db.from("equipo_roles").select("permisos").eq("id", id).eq("creado_por", yo).maybeSingle();
    if (!actual) volver(AQUI + "/roles", "No se ha encontrado");
    // Del Superadmin solo se puede cambiar el color.
    if (esFijo(actual!.permisos)) {
      await db.from("equipo_roles").update({ permisos: { ...(actual!.permisos as object), _color: colorDe({ _color: texto(f, "color", 7) }) } }).eq("id", id).eq("creado_por", yo);
      refrescar();
      volver(AQUI + "/roles", "Color guardado");
    }
    const { error } = await db.from("equipo_roles").update(v).eq("id", id).eq("creado_por", yo);
    if (error) volver(vuelta, "No se ha podido guardar");
  } else {
    const { error } = await db.from("equipo_roles").insert({ ...v, creado_por: yo });
    if (error) volver(vuelta, "No se ha podido crear");
  }
  refrescar();
  await anotar(id ? "Cambió un rol" : "Creó un rol", { detalle: nombre });
  volver(AQUI + "/roles", "Guardado");
}

export async function duplicarRol(f: FormData) {
  const { db, duenaId: yo } = await admin();
  const { data: r } = await db.from("equipo_roles").select("*").eq("id", uuid(f, "id")).eq("creado_por", yo).maybeSingle();
  if (!r) volver(AQUI + "/roles", "No se ha encontrado");
  await db.from("equipo_roles").insert({ creado_por: yo, nombre: `${r!.nombre} (copia)`.slice(0, 60), descripcion: r!.descripcion ?? "", permisos: limpiarPermisos(r!.permisos) });
  refrescar();
  await anotar("Duplicó un rol", { detalle: r!.nombre as string });
  volver(AQUI + "/roles", "Duplicado");
}

export async function borrarRol(f: FormData) {
  const { db, duenaId: yo } = await admin();
  const id = uuid(f, "id");
  const { data: r } = await db.from("equipo_roles").select("permisos").eq("id", id).eq("creado_por", yo).maybeSingle();
  if (!r || esFijo(r.permisos)) volver(AQUI + "/roles", "El rol Superadmin no se puede eliminar");
  const { count } = await db.from("equipo_miembros").select("id", { count: "exact", head: true }).contains("rol_ids", [id]);
  if (count) volver(AQUI + "/roles/" + id, `Lo tienen ${count} persona(s): cámbiales antes el rol`);
  const cual = await nombreDe("equipo_roles", id);
  await db.from("equipo_roles").delete().eq("id", id).eq("creado_por", yo);
  refrescar();
  await anotar("Eliminó un rol", { detalle: cual });
  volver(AQUI + "/roles", "Eliminado");
}

// ---- Miembros ----
function leerMatriz(f: FormData) {
  return Object.fromEntries(SECCIONES.map((s) => [s, texto(f, "p_" + s)]));
}

// Crea la cuenta si no la tiene y manda el correo para elegir contraseña.
async function mandarInvitacion(email: string, nombre: string) {
  const { db } = await admin();
  const { data: perfil } = await db.from("profiles").select("id, rol").ilike("email", email).maybeSingle();
  let ruta: string;
  if (perfil && perfil.rol !== "coach" && perfil.rol !== "admin") return "Ya tiene cuenta: que entre como siempre y pulse «Ir a gestión» en su Perfil.";
  if (perfil) {
    const { data } = await db.auth.admin.generateLink({ type: "recovery", email });
    if (!data.properties?.hashed_token) return "No se ha podido crear el enlace de invitación.";
    ruta = `/auth/confirmar?token_hash=${data.properties.hashed_token}&type=recovery`;
  } else {
    const { data, error } = await invitar(email);
    if (error || !data.user) return "La ficha está guardada, pero no se ha podido crear su cuenta.";
    await db.from("profiles").update({ rol: "coach", nombre }).eq("id", data.user.id);
    ruta = `/auth/confirmar?token_hash=${data.properties.hashed_token}&type=invite`;
  }
  return (await enviarCorreo(correoInvitacion({ para: email, alumno: false, ruta, idioma: "es" }))) ? "Invitación enviada." : "Cuenta lista, pero no se ha podido enviar el correo.";
}

export async function guardarMiembro(f: FormData) {
  const { db, duenaId: yo } = await admin();
  const id = texto(f, "id") ? uuid(f, "id") : null;
  const vuelta = AQUI + "/miembros/" + (id ?? "nuevo");
  const nombre = texto(f, "nombre", 80);
  if (!nombre) volver(vuelta, "Escribe el nombre");
  const [{ data: actual }, { data: roles }] = await Promise.all([
    id ? db.from("equipo_miembros").select("email, rol_ids").eq("id", id).eq("creado_por", yo).maybeSingle() : Promise.resolve({ data: null }),
    db.from("equipo_roles").select("id, nombre, permisos").eq("creado_por", yo),
  ]);
  if (id && !actual) volver(AQUI, "No existe");
  const superId = (roles ?? []).find((r) => esFijo(r.permisos))?.id as string | undefined;
  const esSuper = !!superId && ((actual?.rol_ids as string[] | undefined) ?? []).includes(superId);
  // Una cuenta de administración ya lo puede todo: su correo y sus roles no se cambian aquí.
  const esAdministrador = !esSuper && !!actual && (await db.from("profiles").select("rol").ilike("email", actual.email as string).maybeSingle()).data?.rol === "admin";
  // El correo de Superadmin no se cambia, y ese rol no se puede dar a nadie más.
  const email = esSuper || esAdministrador ? (actual!.email as string) : texto(f, "email", 160).toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) volver(vuelta, "Escribe un correo válido");
  // Los permisos solo valen en cuentas de equipo: un correo de cliente no sirve.
  if (!esSuper && !esAdministrador) {
    const { data: ya } = await db.from("profiles").select("rol").eq("email", email).maybeSingle();
    if (ya && (ya.rol === "archivado" || (!id && ya.rol === "admin"))) volver(vuelta, "Ese correo no se puede añadir al equipo");
  }
  const marcados = uuids(f, "rol_ids");
  const elegidos = (roles ?? []).filter((r) => marcados.includes(r.id as string) && r.id !== superId);
  const base = combinar(elegidos.map((r) => r.permisos));
  const puesto: Permisos = limpiarPermisos(leerMatriz(f));
  const propios = !esSuper && !esAdministrador && SECCIONES.some((s) => puesto[s] !== base[s]);
  const todos = esSuper || f.has("todos_clientes");
  const datos = {
    nombre, email, telefono: texto(f, "telefono", 30), rol_ids: [...(esSuper ? [superId!] : []), ...elegidos.map((r) => r.id as string)],
    accesos: propios ? puesto : null, solo_asignados: !esSuper && !esAdministrador && f.has("solo_asignados"), todos_clientes: todos, clientes: todos ? [] : uuids(f, "clientes"),
  };
  const { data: m, error } = id
    ? await db.from("equipo_miembros").update(datos).eq("id", id).eq("creado_por", yo).select("id").single()
    : await db.from("equipo_miembros").insert({ ...datos, creado_por: yo }).select("id").single();
  if (error || !m) volver(vuelta, error?.code === "23505" ? "Ya hay un miembro con ese correo" : "No se ha podido guardar");
  await db.from("centro_miembros").delete().eq("miembro_id", m!.id);
  const centros = uuids(f, "centros");
  if (centros.length) await db.from("centro_miembros").insert(centros.map((c) => ({ centro_id: c, miembro_id: m!.id })));
  const aviso = id ? "" : " " + (await mandarInvitacion(email, nombre));
  // Quien tiene el rol Entrenador/a sale al elegir entrenador/a en cada clase.
  await db.from("profiles").update({ es_coach: daClases(roles ?? [], datos.rol_ids) }).ilike("email", email);
  refrescar();
  await anotar(id ? "Cambió a un miembro del equipo" : "Añadió a un miembro del equipo", { detalle: nombre });
  volver(AQUI, (id ? "Guardado." : "Miembro creado.") + aviso);
}

// Desactivar, eliminar o reinvitar: nunca sobre la cuenta Superadmin.
async function miembroNoSuper(f: FormData) {
  const { db, duenaId: yo } = await admin();
  const { data: m } = await db.from("equipo_miembros").select("id, nombre, email, rol_ids, activo").eq("id", uuid(f, "id")).eq("creado_por", yo).maybeSingle();
  if (!m) volver(AQUI, "No existe");
  const { data: roles } = await db.from("equipo_roles").select("id, nombre, permisos").eq("creado_por", yo);
  if ((roles ?? []).some((r) => esFijo(r.permisos) && (m!.rol_ids as string[]).includes(r.id as string))) volver(AQUI, "La cuenta Superadmin no se puede desactivar ni eliminar");
  const { data: cuenta } = await db.from("profiles").select("rol").ilike("email", m!.email as string).maybeSingle();
  if (cuenta?.rol === "admin") volver(AQUI, "Tiene una cuenta de administrador/a: no se desactiva ni se elimina desde aquí");
  return { db, m: m!, roles: roles ?? [] };
}

export async function reenviarInvitacion(f: FormData) {
  const { m } = await miembroNoSuper(f);
  await anotar("Reenvió una invitación", { detalle: m.nombre as string });
  volver(AQUI, await mandarInvitacion(m.email as string, m.nombre as string));
}

export async function activarMiembro(f: FormData) {
  const { db, m, roles } = await miembroNoSuper(f);
  if (!m.activo) await db.from("profiles").update({ es_coach: daClases(roles, m.rol_ids as string[]) }).ilike("email", m.email as string);
  await db.from("equipo_miembros").update({ activo: !m.activo }).eq("id", m.id);
  if (m.activo) await db.from("profiles").update({ es_coach: false }).ilike("email", m.email as string).neq("rol", "admin");
  refrescar();
  await anotar(m.activo ? "Desactivó a un miembro del equipo" : "Activó a un miembro del equipo", { detalle: m.nombre as string });
  volver(AQUI, m.activo ? "Desactivado" : "Activado");
}

export async function borrarMiembro(f: FormData) {
  const { db, m } = await miembroNoSuper(f);
  await db.from("profiles").update({ es_coach: false }).ilike("email", m.email as string).neq("rol", "admin");
  await db.from("equipo_miembros").delete().eq("id", m.id);
  refrescar();
  await anotar("Eliminó a un miembro del equipo", { detalle: m.nombre as string });
  volver(AQUI, "Eliminado");
}

// ---- Ubicaciones ----
export async function guardarUbicacion(f: FormData) {
  const { db, duenaId: yo } = await admin();
  const id = texto(f, "id") ? uuid(f, "id") : null;
  const vuelta = AQUI + "/ubicaciones/" + (id ?? "nueva");
  const nombre = texto(f, "nombre", 80);
  if (!nombre) volver(vuelta, "Ponle un nombre");
  const v = {
    nombre, tipo: texto(f, "tipo") === "online" ? "online" : "presencial", direccion: texto(f, "direccion", 200), codigo_postal: texto(f, "codigo_postal", 12), poblacion: texto(f, "poblacion", 80),
    provincia: texto(f, "provincia", 80), pais: texto(f, "pais", 80), telefono: texto(f, "telefono", 30), email: texto(f, "email", 120), activo: id ? f.has("activo") : true, tipos_clase: uuids(f, "tipos_clase"),
  };
  const { data: c, error } = id
    ? await db.from("centros").update(v).eq("id", id).eq("creado_por", yo).select("id").single()
    : await db.from("centros").insert({ ...v, creado_por: yo }).select("id").single();
  if (error || !c) volver(vuelta, "No se ha podido guardar");
  refrescar();
  await anotar(id ? "Cambió una ubicación" : "Creó una ubicación", { detalle: nombre });
  volver(AQUI + "/ubicaciones", "Guardado");
}

export async function borrarUbicacion(f: FormData) {
  const { db, duenaId: yo } = await admin();
  const cual = await nombreDe("centros", uuid(f, "id"));
  await db.from("centros").delete().eq("id", uuid(f, "id")).eq("creado_por", yo);
  refrescar();
  await anotar("Eliminó una ubicación", { detalle: cual });
  volver(AQUI + "/ubicaciones", "Eliminada");
}

export async function activarUbicacion(f: FormData) {
  const { db, duenaId: yo } = await admin();
  const id = uuid(f, "id");
  const { data: c } = await db.from("centros").select("activo").eq("id", id).eq("creado_por", yo).maybeSingle();
  if (c) await db.from("centros").update({ activo: !c.activo }).eq("id", id);
  refrescar();
  await anotar(c?.activo ? "Desactivó una ubicación" : "Activó una ubicación", { detalle: await nombreDe("centros", id), si: !!c });
  volver(AQUI + "/ubicaciones", c?.activo ? "Desactivada" : "Activada");
}

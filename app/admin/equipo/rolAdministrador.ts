import "server-only";
import { createHash } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { esFijo, SECCIONES } from "./permisos";

const todo = { ...Object.fromEntries(SECCIONES.map((s) => [s, "editar"])), _clientes: "todos" };
const SUPER = { nombre: "Superadmin", descripcion: "Acceso total a todo: ubicaciones, clientes y equipo." };

// Siempre existe el rol Superadmin (no se puede cambiar) y lo tiene una sola persona: la dueña de la cuenta.
// Los demás roles los crea ella cuando los necesite.
export async function asegurarEquipo(duenaId: string) {
  const db = createAdminClient();
  const { data: roles, error } = await db.from("equipo_roles").select("id, nombre, permisos").eq("creado_por", duenaId);
  if (error) return;
  const fijo = roles.find((r) => esFijo(r.permisos));
  let superId = fijo?.id as string | undefined;
  if (fijo?.nombre !== SUPER.nombre) {
    const v = { ...SUPER, permisos: { ...todo, _fijo: true } };
    if (superId) await db.from("equipo_roles").update(v).eq("id", superId);
    else superId = (await db.from("equipo_roles").insert({ ...v, creado_por: duenaId }).select("id").single()).data?.id;
  }
  const { data: yo } = await db.from("profiles").select("nombre, email").eq("id", duenaId).single();
  if (!superId || !yo?.email) return;
  const email = String(yo.email).toLowerCase();
  const { data: mio } = await db.from("equipo_miembros").select("id, rol_ids").eq("creado_por", duenaId).eq("email", email).maybeSingle();
  if (!mio) await db.from("equipo_miembros").insert({ creado_por: duenaId, nombre: (yo.nombre as string) || "Superadmin", email, rol_ids: [superId], todos_clientes: true });
  else if (!(mio.rol_ids as string[]).includes(superId)) await db.from("equipo_miembros").update({ rol_ids: [superId], activo: true, todos_clientes: true }).eq("id", mio.id);

  // Los roles de serie y una ficha para cada otra cuenta de administración.
  const { data: admins } = await db.from("profiles").select("nombre, apellidos, email, telefono").eq("rol", "admin").neq("id", duenaId);
  const rol = async (nombre: string, permisos: Record<string, string>) =>
    (roles.find((r) => r.nombre === nombre)?.id as string | undefined) ?? ((await db.from("equipo_roles").insert({ creado_por: duenaId, nombre, descripcion: "", permisos }).select("id").single()).data?.id as string | undefined);
  if (roles.filter((r) => !esFijo(r.permisos)).length === 0) await rol("Entrenador/a", { Clientes: "editar", Entrenamiento: "editar", Reservas: "editar", Tarifas: "ver", Informes: "no", Equipo: "no", _clientes: "todos" });
  if (!admins?.length) return;
  // Identificador fijo por cuenta: aunque la pantalla se cargue dos veces a la vez, el rol no se duplica.
  let adminId = roles.find((r) => r.nombre === "Administrador")?.id as string | undefined;
  if (!adminId) {
    const h = createHash("sha256").update("administrador:" + duenaId).digest("hex");
    adminId = `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
    await db.from("equipo_roles").upsert({ id: adminId, creado_por: duenaId, nombre: "Administrador", descripcion: "Acceso total a la aplicación.", permisos: todo }, { onConflict: "id", ignoreDuplicates: true });
  }
  const { data: ya } = await db.from("equipo_miembros").select("email").eq("creado_por", duenaId);
  const faltan = admins.filter((a) => a.email && !(ya ?? []).some((m) => String(m.email).toLowerCase() === String(a.email).toLowerCase()));
  if (adminId && faltan.length) await db.from("equipo_miembros").insert(faltan.map((a) => ({ creado_por: duenaId, nombre: [a.nombre, a.apellidos].filter(Boolean).join(" ") || (a.email as string), email: String(a.email).toLowerCase(), telefono: (a.telefono as string) ?? "", rol_ids: [adminId], todos_clientes: true })));
}

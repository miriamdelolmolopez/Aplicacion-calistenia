import Tabla from "./Tabla";
import Link from "next/link";
import { admin } from "@/lib/yo";
import Avatar from "../../Avatar";
import { Boton } from "../../Cliente";
import CabEquipo from "./Cab";
import Avatares from "./Avatares";
import { colorDe, estiloRol, esFijo } from "./permisos";
import { asegurarEquipo } from "./rolAdministrador";
import { activarMiembro, reenviarInvitacion } from "./acciones";

export default async function Miembros() {
  const { db, duenaId: yo } = await admin("Equipo");
  await asegurarEquipo(yo);
  const [{ data: miembros }, { data: roles }, { data: enlaces }, { data: centros }, { data: clientes }, { data: donde }, { data: admins }] = await Promise.all([
    db.from("equipo_miembros").select("*").eq("creado_por", yo).order("creado_en"),
    db.from("equipo_roles").select("id, nombre, permisos").eq("creado_por", yo),
    db.from("centro_miembros").select("centro_id, miembro_id"),
    db.from("centros").select("id, nombre").eq("creado_por", yo),
    db.from("profiles").select("id, nombre, email").eq("rol", "alumno"),
    db.from("cliente_centros").select("user_id, centros"),
    db.from("profiles").select("email").eq("rol", "admin"),
  ]);
  const conTodo = new Set((admins ?? []).map((x) => String(x.email).toLowerCase()));
  // Quién no ha entrado todavía: «Invitación pendiente».
  const { data: cuentas } = await db.from("profiles").select("id, email").in("email", (miembros ?? []).map((m) => m.email as string));
  const entro = new Set<string>();
  await Promise.all((cuentas ?? []).map(async (c) => {
    const { data } = await db.auth.admin.getUserById(c.id as string);
    if (data.user?.last_sign_in_at) entro.add(String(c.email).toLowerCase());
  }));
  return (
    <>
      <CabEquipo actual="miembros" />
      <p className="crear"><Link className="b" href="/admin/equipo/miembros/nuevo">+ Crear</Link></p>
      <Tabla clase="te5" buscar="miembro" columnas={["Miembro", "Roles", "Ubicaciones asignadas", "Clientes asignados", "Estado"]} filas={(miembros ?? []).map((m) => {
        const suyos = (roles ?? []).filter((r) => (m.rol_ids as string[]).includes(r.id as string));
        const esSuper = suyos.some((r) => esFijo(r.permisos));
        const esAdministrador = !esSuper && conTodo.has(String(m.email).toLowerCase());
        const ids = (enlaces ?? []).filter((e) => e.miembro_id === m.id).map((e) => e.centro_id as string);
        const lugares = esSuper ? ["Todas"] : (centros ?? []).filter((c) => ids.includes(c.id as string)).map((c) => c.nombre as string);
        const asignados = (clientes ?? []).filter((c) =>
          esSuper || (esAdministrador && m.todos_clientes) ? true : m.todos_clientes ? ((donde ?? []).find((d) => d.user_id === c.id)?.centros as string[] | undefined)?.some((x) => ids.includes(x)) : (m.clientes as string[]).includes(c.id as string));
        const estado = !m.activo ? ["mal", "Desactivado"] : esSuper || entro.has(m.email as string) ? ["ok", "Activo"] : ["am", "Invitación pendiente"];
        const href = `/admin/equipo/miembros/${m.id}`;
        return { id: m.id as string, claves: [m.nombre as string, suyos.map((r) => r.nombre as string).join(" "), lugares.join(" "), asignados.length, estado[1], m.email as string], fila: (
          <div className="te te5 pers">
            <Link href={href} className="quien"><Avatar nombre={m.nombre as string} /><span><b>{m.nombre as string}</b><small>{m.email as string}</small></span></Link>
            <span>{suyos.map((r) => <span className="pill" key={r.id as string} style={estiloRol(colorDe(r.permisos))}>{r.nombre as string}</span>)}</span>
            <span>{lugares.length ? lugares.map((l) => <span className="pill n" key={l}>{l}</span>) : <small>—</small>}</span>
            <span><Avatares nombres={asignados.map((c) => (c.nombre as string) || (c.email as string))} uno="alumno/a" varios="alumnos/as" /></span>
            <span><span className={`pill ${estado[0]}`}>{estado[1]}</span></span>
            <details className="mn"><summary aria-label="Opciones">⋮</summary><div>
              <Link href={href}>Editar miembro y permisos</Link>
              {!esSuper && !esAdministrador && (
                <>
                  <form action={reenviarInvitacion}><input type="hidden" name="id" value={m.id as string} /><Boton clase="" confirma={`¿Enviar la invitación a ${m.email}?`}>Reenviar invitación</Boton></form>
                  <form action={activarMiembro}><input type="hidden" name="id" value={m.id as string} /><Boton clase="">{m.activo ? "Desactivar" : "Activar"}</Boton></form>
                </>
              )}
            </div></details>
          </div>
        ) };
      })} />
    </>
  );
}

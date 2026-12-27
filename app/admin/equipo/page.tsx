import Ordenable from "../../Ordenar";
import Link from "next/link";
import { admin } from "@/lib/yo";
import { Tarjeta } from "../../ui";
import { Boton } from "../../Cliente";
import CabEquipo from "./Cab";
import Avatares from "./Avatares";
import { esFijo } from "./permisos";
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
    db.from("profiles").select("id, nombre, apellidos, email").eq("rol", "admin"),
  ]);
  const enLista = new Set((miembros ?? []).map((m) => String(m.email).toLowerCase()));
  const otrosAdmin = (admins ?? []).filter((x) => x.email && !enLista.has(String(x.email).toLowerCase()));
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
      <Link className="b" href="/admin/equipo/miembros/nuevo" style={{ display: "inline-block", marginBottom: 12 }}>+ Miembro nuevo</Link>
      <Ordenable buscar="miembro" clase="" nombres={["A → Z", "Z → A"]}>
      {(miembros ?? []).map((m) => {
        const suyos = (roles ?? []).filter((r) => (m.rol_ids as string[]).includes(r.id as string));
        const esSuper = suyos.some((r) => esFijo(r.permisos));
        const ids = (enlaces ?? []).filter((e) => e.miembro_id === m.id).map((e) => e.centro_id as string);
        const lugares = esSuper ? ["Todas las ubicaciones"] : (centros ?? []).filter((c) => ids.includes(c.id as string)).map((c) => c.nombre as string);
        const asignados = (clientes ?? []).filter((c) =>
          esSuper ? true : m.todos_clientes ? ((donde ?? []).find((d) => d.user_id === c.id)?.centros as string[] | undefined)?.some((x) => ids.includes(x)) : (m.clientes as string[]).includes(c.id as string));
        const estado = !m.activo ? ["mal", "Desactivado"] : esSuper || entro.has(m.email as string) ? ["ok", "Activo"] : ["am", "Invitación pendiente"];
        const href = `/admin/equipo/miembros/${m.id}`;
        return (
          <Tarjeta key={m.id as string} href={href} t={m.nombre as string} s={m.email as string}
            extra={<>
              {suyos.map((r) => <span className="pill" key={r.id as string}>{r.nombre as string}</span>)}
              {lugares.map((l) => <span className="pill n" key={l}>{l}</span>)}
              <span className={`pill ${estado[0]}`}>{estado[1]}</span>
              <Avatares nombres={asignados.map((c) => (c.nombre as string) || (c.email as string))} uno="alumno/a" varios="alumnos/as" />
            </>}>
            <Link href={href}>Editar miembro y permisos</Link>
            {!esSuper && (
              <>
                <form action={reenviarInvitacion}><input type="hidden" name="id" value={m.id as string} /><Boton clase="" confirma={`¿Enviar la invitación a ${m.email}?`}>Reenviar invitación</Boton></form>
                <form action={activarMiembro}><input type="hidden" name="id" value={m.id as string} /><Boton clase="">{m.activo ? "Desactivar" : "Activar"}</Boton></form>
              </>
            )}
          </Tarjeta>
        );
      })}
      {otrosAdmin.map((x) => (
        <Tarjeta key={x.id as string} href={`/admin/clientes/${x.id}`} t={[x.nombre, x.apellidos].filter(Boolean).join(" ") || (x.email as string)} s={x.email as string}
          extra={<><span className="pill">Administrador/a</span><span className="pill n">Todas las ubicaciones</span><span className="pill ok">Activo</span></>} />
      ))}
      </Ordenable>
    </>
  );
}

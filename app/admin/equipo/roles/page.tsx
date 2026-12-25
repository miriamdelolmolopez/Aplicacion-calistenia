import Ordenable from "../../../Ordenar";
import Link from "next/link";
import { admin } from "@/lib/yo";
import { Tarjeta } from "../../../ui";
import { Boton } from "../../../Cliente";
import CabEquipo from "../Cab";
import Avatares from "../Avatares";
import { borrarRol, duplicarRol } from "../acciones";
import { esFijo, limpiarPermisos, SECCIONES } from "../permisos";
import { asegurarEquipo } from "../rolAdministrador";

export default async function Roles() {
  const { db, duenaId: yo } = await admin("Equipo");
  await asegurarEquipo(yo);
  const [{ data: roles }, { data: miembros }] = await Promise.all([db.from("equipo_roles").select("id, nombre, descripcion, permisos").eq("creado_por", yo).order("creado_en"), db.from("equipo_miembros").select("nombre, rol_ids").eq("creado_por", yo)]);
  const orden = [...(roles ?? [])].sort((a, b) => Number(esFijo(b.permisos)) - Number(esFijo(a.permisos)));
  return (
    <>
      <CabEquipo actual="roles" />
      <Link className="b" href="/admin/equipo/roles/nuevo" style={{ display: "inline-block", marginBottom: 12 }}>+ Rol nuevo</Link>
      <Ordenable buscar="rol" clase="" nombres={["Orden normal", "Orden inverso"]}>
      {orden.map((r) => {
        const p = limpiarPermisos(r.permisos);
        const con = SECCIONES.filter((s) => p[s] !== "no");
        const fijo = esFijo(r.permisos);
        const href = `/admin/equipo/roles/${r.id}`;
        return (
          <Tarjeta key={r.id as string} href={href} t={r.nombre as string} s={(r.descripcion as string) || undefined} menu={!fijo}
            extra={<>
              {con.length === SECCIONES.length ? <span className="pill">Todas las secciones</span> : <>{con.slice(0, 3).map((s) => <span className="pill" key={s}>{s}</span>)}{con.length > 3 && <span className="pill n">+{con.length - 3} más</span>}</>}
              <Avatares nombres={(miembros ?? []).filter((m) => (m.rol_ids as string[]).includes(r.id as string)).map((m) => m.nombre as string)} uno="miembro" varios="miembros" />
            </>}>
            <Link href={href}>Editar permisos</Link>
            <form action={duplicarRol}><input type="hidden" name="id" value={r.id as string} /><Boton clase="">Duplicar rol</Boton></form>
            <form action={borrarRol}><input type="hidden" name="id" value={r.id as string} /><Boton clase="" confirma={`¿Eliminar «${r.nombre}»?`}>Eliminar</Boton></form>
          </Tarjeta>
        );
      })}
      </Ordenable>
    </>
  );
}

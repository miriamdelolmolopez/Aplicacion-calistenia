import Tabla from "../Tabla";
import Link from "next/link";
import { admin } from "@/lib/yo";
import { Boton } from "../../../Cliente";
import CabEquipo from "../Cab";
import Avatares from "../Avatares";
import { borrarRol, duplicarRol } from "../acciones";
import { colorDe, estiloRol, esFijo, limpiarPermisos, SECCIONES } from "../permisos";
import { asegurarEquipo } from "../rolAdministrador";

export default async function Roles() {
  const { db, duenaId: yo } = await admin("Equipo");
  await asegurarEquipo(yo);
  const [{ data: roles }, { data: miembros }] = await Promise.all([db.from("equipo_roles").select("id, nombre, descripcion, permisos").eq("creado_por", yo).order("creado_en"), db.from("equipo_miembros").select("nombre, rol_ids").eq("creado_por", yo)]);
  const orden = [...(roles ?? [])].sort((a, b) => Number(esFijo(b.permisos)) - Number(esFijo(a.permisos)));
  return (
    <>
      <CabEquipo actual="roles" />
      <p className="crear"><Link className="b" href="/admin/equipo/roles/nuevo">+ Crear</Link></p>
      <Tabla clase="te3" buscar="rol" columnas={["Nombre del rol", "Accesos", "Miembros"]} filas={orden.map((r) => {
        const p = limpiarPermisos(r.permisos);
        const con = SECCIONES.filter((s) => p[s] !== "no");
        const fijo = esFijo(r.permisos);
        const href = `/admin/equipo/roles/${r.id}`;
        return { id: r.id as string, claves: [r.nombre as string, con.length, (miembros ?? []).filter((m) => (m.rol_ids as string[]).includes(r.id as string)).length], fila: (
          <div className="te te3 pers">
            <Link href={href}><b><span className="pill rol" style={estiloRol(colorDe(r.permisos))}>{r.nombre as string}</span></b><small>{r.descripcion as string}</small></Link>
            <span>{con.length === SECCIONES.length ? <span className="pill">Todas las secciones</span> : <>{con.slice(0, 3).map((x) => <span className="pill" key={x}>{x}</span>)}{con.length > 3 && <span className="pill n">+{con.length - 3} más</span>}</>}{!fijo && <Link className="lapiz" href={href} aria-label={`Editar accesos de ${r.nombre}`}>✎</Link>}</span>
            <span><Avatares nombres={(miembros ?? []).filter((m) => (m.rol_ids as string[]).includes(r.id as string)).map((m) => m.nombre as string)} uno="miembro" varios="miembros" /></span>
            {fijo ? <span className="gris" title="No se puede cambiar">🔒</span> : <details className="mn"><summary aria-label="Opciones">⋮</summary><div>
              <Link href={href}>Editar permisos</Link>
              <form action={duplicarRol}><input type="hidden" name="id" value={r.id as string} /><Boton clase="">Duplicar rol</Boton></form>
              <form action={borrarRol}><input type="hidden" name="id" value={r.id as string} /><Boton clase="" confirma={`¿Eliminar «${r.nombre}»?`}>Eliminar</Boton></form>
            </div></details>}
          </div>
        ) };
      })} />
    </>
  );
}

import Ordenable from "../../../Ordenar";
import Link from "next/link";
import { admin } from "@/lib/yo";
import { Boton } from "../../../Cliente";
import CabEquipo from "../Cab";
import Avatares from "../Avatares";
import { activarUbicacion } from "../acciones";

export default async function Ubicaciones() {
  const { db, duenaId: yo } = await admin("Equipo");
  const [{ data: centros }, { data: enlaces }, { data: miembros }, { data: clientes }, { data: alumnos }] = await Promise.all([
    db.from("centros").select("*").eq("creado_por", yo).order("nombre"),
    db.from("centro_miembros").select("centro_id, miembro_id"),
    db.from("equipo_miembros").select("id, nombre").eq("creado_por", yo),
    db.from("cliente_centros").select("user_id, todos, centros"),
    db.from("profiles").select("id").eq("rol", "alumno"),
  ]);
  const activos = new Set((alumnos ?? []).map((a) => a.id as string));
  return (
    <>
      <CabEquipo actual="ubicaciones" />
      <p className="crear"><Link className="b" href="/admin/equipo/ubicaciones/nueva">+ Crear</Link></p>
      {(centros ?? []).length === 0 && <p className="gris">Todavía no hay ubicaciones.</p>}
      <Ordenable cabecera={<div className="cab te te5"><span>Ubicación</span><span>Teléfono / Contacto</span><span>Equipo</span><span>Clientes activos</span><span>Estado</span></div>} buscar="ubicación" clase="" nombres={["A → Z", "Z → A"]}>
      {(centros ?? []).map((c) => {
        const equipo = (enlaces ?? []).filter((e) => e.centro_id === c.id).map((e) => (miembros ?? []).find((m) => m.id === e.miembro_id)?.nombre as string).filter(Boolean);
        const n = (clientes ?? []).filter((x) => activos.has(x.user_id as string) && (x.todos || (x.centros as string[]).includes(c.id as string))).length;
        const href = `/admin/equipo/ubicaciones/${c.id}`;
        return (
          <div className="te te5 pers" data-busca="" key={c.id as string}>
            <Link href={href}><b>{c.nombre as string}</b><small>{c.tipo === "online" ? "Online" : [c.direccion, c.poblacion].filter(Boolean).join(", ") || "Sin dirección"}</small></Link>
            <span>{(c.telefono as string) || "—"}<small>{c.email as string}</small></span>
            <span><Avatares nombres={equipo} uno="miembro" varios="miembros" /></span>
            <span>{n} alumnos/as</span>
            <span><span className={`pill ${c.activo ? "ok" : "mal"}`}>{c.activo ? "Activa" : "Desactivada"}</span></span>
            <details className="mn"><summary aria-label="Opciones">⋮</summary><div>
              <Link href={href}>Editar ubicación</Link>
              <form action={activarUbicacion}><input type="hidden" name="id" value={c.id as string} /><Boton clase="">{c.activo ? "Desactivar" : "Activar"}</Boton></form>
            </div></details>
          </div>
        );
      })}
      </Ordenable>
    </>
  );
}

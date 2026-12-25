import Ordenable from "../../../Ordenar";
import Link from "next/link";
import { admin } from "@/lib/yo";
import { Tarjeta } from "../../../ui";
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
      <Link className="b" href="/admin/equipo/ubicaciones/nueva" style={{ display: "inline-block", marginBottom: 12 }}>+ Ubicación nueva</Link>
      {(centros ?? []).length === 0 && <p className="gris">Todavía no hay ubicaciones.</p>}
      <Ordenable buscar="ubicación" clase="" nombres={["A → Z", "Z → A"]}>
      {(centros ?? []).map((c) => {
        const equipo = (enlaces ?? []).filter((e) => e.centro_id === c.id).map((e) => (miembros ?? []).find((m) => m.id === e.miembro_id)?.nombre as string).filter(Boolean);
        const n = (clientes ?? []).filter((x) => activos.has(x.user_id as string) && (x.todos || (x.centros as string[]).includes(c.id as string))).length;
        const href = `/admin/equipo/ubicaciones/${c.id}`;
        return (
          <Tarjeta key={c.id as string} href={href} t={c.nombre as string}
            s={<>{c.tipo === "online" ? "Online" : [c.direccion, c.poblacion].filter(Boolean).join(", ") || "Sin dirección"}{(c.telefono || c.email) && <><br />{[c.telefono, c.email].filter(Boolean).join(" · ")}</>}</>}
            extra={<>
              <span className={`pill ${c.activo ? "ok" : "mal"}`}>{c.activo ? "Activa" : "Desactivada"}</span>
              <span className="pill n">{n} alumnos/as activos</span>
              <Avatares nombres={equipo} uno="miembro" varios="miembros" />
            </>}>
            <Link href={href}>Editar ubicación</Link>
            <form action={activarUbicacion}><input type="hidden" name="id" value={c.id as string} /><Boton clase="">{c.activo ? "Desactivar" : "Activar"}</Boton></form>
          </Tarjeta>
        );
      })}
      </Ordenable>
    </>
  );
}

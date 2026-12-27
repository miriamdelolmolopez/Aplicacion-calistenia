import ColorTipo from "../../../reservas/ColorTipo";
import Lista from "../page";
import Link from "next/link";
import Ventana from "../../Ventana";
import { notFound } from "next/navigation";
import { admin } from "@/lib/yo";
import { Campo } from "../../../../ui";
import { Boton } from "../../../../Cliente";
import { guardarRol } from "../../acciones";
import Matriz from "../../Matriz";
import { colorDe, esFijo, limpiarPermisos } from "../../permisos";

export default async function Rol({ params }: { params: Promise<{ id: string }> }) {
  const { db, duenaId: yo } = await admin("Equipo");
  const { id } = await params;
  const nuevo = id === "nuevo";
  const { data: r } = nuevo ? { data: null } : await db.from("equipo_roles").select("*").eq("id", id).eq("creado_por", yo).maybeSingle();
  if (!nuevo && !r) notFound();
  const fijo = esFijo(r?.permisos);
  const p = limpiarPermisos(r?.permisos);
  return (
    <>
    <Lista />
    <Ventana cerrar="/admin/equipo/roles" titulo={r ? `Editar ${r.nombre}` : "Rol nuevo"}>
      {fijo && <p className="gris">El rol Superadmin tiene acceso a todo, lo tiene una sola persona y sus permisos no se pueden cambiar. El color sí.</p>}
      <form action={guardarRol} className="tarifa-form">
        {r && <input type="hidden" name="id" value={r.id as string} />}
        {fijo && <input type="hidden" name="solo_color" value="1" />}
        <ColorTipo inicial={colorDe(r?.permisos)} />
        <fieldset disabled={fijo} style={{ border: 0, padding: 0, display: "grid", gap: 10 }}>
          <Campo n="nombre" t="Nombre del rol *" v={r?.nombre as string} req />
          <Campo n="descripcion" t="Descripción corta" v={r?.descripcion as string} />
          <label className="onoff"><input type="checkbox" name="solo_asignados" defaultChecked={p._clientes === "asignados"} /><i /> Solo puede ver y gestionar los clientes que tenga asignados</label>
          <Matriz valores={p} />
        </fieldset>
        <div className="botones"><Boton clase="b">{fijo ? "Guardar color" : r ? "Guardar" : "Crear"}</Boton><Link className="b x" href="/admin/equipo/roles" scroll={false}>Cancelar</Link></div>
      </form>
    </Ventana>
    </>
  );
}

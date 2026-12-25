import { notFound } from "next/navigation";
import { admin } from "@/lib/yo";
import { Atras, Campo } from "../../../../ui";
import { Boton } from "../../../../Cliente";
import { borrarServicio, guardarServicio } from "../acciones";

export default async function Servicio({ params }: { params: Promise<{ clave: string }> }) {
  const { db } = await admin("Tarifas");
  const { clave } = await params;
  const nuevo = clave === "nuevo";
  const { data: s } = nuevo ? { data: null } : await db.from("tipos_servicio").select("clave, nombre, orden, activo").eq("clave", clave).maybeSingle();
  if (!nuevo && !s) notFound();
  return (
    <>
      <Atras href="/admin/tarifas/servicios" t="Tipos de servicio" />
      <h1>{(s?.nombre as string) ?? "Tipo de servicio nuevo"}</h1>
      <form action={guardarServicio} className="tarifa-form">
        {s && <input type="hidden" name="clave" value={s.clave as string} />}
        <Campo n="nombre" t="Nombre" v={s?.nombre as string} req />
        {s && <Campo n="orden" t="Orden" type="number" v={String(s.orden)} min={0} />}
        {s && <label className="onoff"><input type="checkbox" name="activo" defaultChecked={s.activo as boolean} /><i /> Activo</label>}
        <Boton clase="b ancho">Guardar</Boton>
      </form>
      {s && <form action={borrarServicio} style={{ marginTop: 10 }}><input type="hidden" name="clave" value={s.clave as string} /><Boton clase="b x ancho" confirma="¿Eliminar este tipo de servicio?">Eliminar</Boton></form>}
    </>
  );
}

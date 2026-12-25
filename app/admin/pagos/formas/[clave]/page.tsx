import { admin } from "@/lib/yo";
import { notFound } from "next/navigation";
import { todasLasFormas } from "@/lib/formasPago";
import { Atras, Campo } from "../../../../ui";
import { Boton } from "../../../../Cliente";
import { borrarForma, guardarForma } from "../acciones";

export default async function Forma({ params }: { params: Promise<{ clave: string }> }) {
  await admin("Tarifas");
  const { clave } = await params;
  const formas = await todasLasFormas();
  const nueva = clave === "nueva";
  const f = formas.find((x) => x.clave === clave);
  if (!nueva && !f) notFound();
  return (
    <>
      <Atras href="/admin/pagos/formas" t="Formas de pago" />
      <h1>{f?.nombre ?? "Forma de pago nueva"}</h1>
      <form action={guardarForma} className="tarifa-form">
        {f && <input type="hidden" name="clave" value={f.clave} />}
        <Campo n="nombre" t="Nombre" v={f?.nombre} req />
        <Campo n="orden" t="Orden" type="number" v={String(f?.orden ?? formas.length + 1)} min={0} />
        {f && <label className="onoff"><input type="checkbox" name="activa" defaultChecked={f.activa} /><i /> Activa</label>}
        <Boton clase="b ancho">Guardar</Boton>
      </form>
      {f && <form action={borrarForma} style={{ marginTop: 10 }}><input type="hidden" name="clave" value={f.clave} /><Boton clase="b x ancho" confirma={`¿Eliminar «${f.nombre}»?`}>Eliminar</Boton></form>}
    </>
  );
}

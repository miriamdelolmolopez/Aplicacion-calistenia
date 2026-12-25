import { notFound } from "next/navigation";
import { admin } from "@/lib/yo";
import { Atras, Campo } from "../../../../ui";
import { Boton } from "../../../../Cliente";
import { borrarDescuento, guardarDescuento } from "../acciones";

type D = { id: string; nombre: string; tipo: string; valor: number; activo: boolean; caduca_en: string | null; usos_max: number | null };

export default async function Descuento({ params }: { params: Promise<{ id: string }> }) {
  const { db } = await admin("Tarifas");
  const { id } = await params;
  const nuevo = id === "nuevo";
  const { data } = nuevo ? { data: null } : await db.from("descuentos").select("id, nombre, tipo, valor, activo, caduca_en, usos_max").eq("id", id).maybeSingle();
  if (!nuevo && !data) notFound();
  const d = data as D | null;
  const usos = nuevo ? 0 : (await db.from("pagos").select("id", { count: "exact", head: true }).eq("descuento_id", id)).count ?? 0;
  return (
    <>
      <Atras href="/admin/pagos/descuentos" t="Descuentos" />
      <h1>{d?.nombre ?? "Descuento nuevo"}</h1>
      <form action={guardarDescuento} className="tarifa-form">
        {d && <input type="hidden" name="id" value={d.id} />}
        <Campo n="nombre" t="Nombre" v={d?.nombre} req />
        <div className="dos">
          <label className="c">Tipo<select name="tipo" defaultValue={d?.tipo ?? "porcentaje"}><option value="porcentaje">Porcentaje (%)</option><option value="importe">Importe fijo (€)</option></select></label>
          <Campo n="valor" t="Valor" v={d ? String(d.tipo === "importe" ? d.valor / 100 : d.valor).replace(".", ",") : ""} req />
        </div>
        <div className="dos">
          <Campo n="caduca_en" t="Caduca el (opcional)" type="date" v={d?.caduca_en ?? ""} />
          <Campo n="usos_max" t="Usos máximos (opcional)" type="number" v={d?.usos_max ? String(d.usos_max) : ""} min={1} />
        </div>
        <label className="onoff"><input type="checkbox" name="activo" defaultChecked={d?.activo ?? true} /><i /> Activo</label>
        <Boton clase="b ancho">Guardar</Boton>
      </form>
      {d && !usos && <form action={borrarDescuento} style={{ marginTop: 10 }}><input type="hidden" name="id" value={d.id} /><Boton clase="b x ancho" confirma={`¿Eliminar «${d.nombre}»?`}>Eliminar</Boton></form>}
      {d && usos > 0 && <p className="gris">Ya se ha usado {usos} {usos === 1 ? "vez" : "veces"}: no se puede eliminar, solo desactivar.</p>}
    </>
  );
}

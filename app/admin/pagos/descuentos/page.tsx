import Ordenable from "../../../Ordenar";
import Link from "next/link";
import { admin } from "@/lib/yo";
import { Tarjeta } from "../../../ui";
import { Boton } from "../../../Cliente";
import { borrarDescuento } from "./acciones";
import CabPagos from "../Cab";

export default async function Descuentos() {
  const { db } = await admin("Tarifas");
  const { data } = await db.from("descuentos").select("id, nombre, tipo, valor, activo, caduca_en, usos_max, pagos(estado)").order("creado_en", { ascending: false });
  const lista = (data ?? []) as unknown as { id: string; nombre: string; tipo: string; valor: number; activo: boolean; caduca_en: string | null; usos_max: number | null; pagos: { estado: string }[] }[];
  return (
    <>
      <CabPagos actual="descuentos" />
      <p className="gris">Los descuentos se aplican al registrar un pago. El pago guarda el precio original, el descuento y el total.</p>
      <Link className="b" href="/admin/pagos/descuentos/nuevo" style={{ display: "inline-block", marginBottom: 12 }}>+ Descuento nuevo</Link>
      {lista.length === 0 && <p className="gris">Todavía no hay descuentos.</p>}
        <Ordenable buscar="por nombre" clase="" nombres={["A → Z", "Z → A"]}>
      {lista.map((d) => {
          const usos = d.pagos.filter((p) => p.estado !== "anulado").length;
          const href = `/admin/pagos/descuentos/${d.id}`;
          return (
            <Tarjeta key={d.id} href={href} t={`${d.nombre} · ${d.tipo === "importe" ? `${d.valor / 100} €` : `${d.valor} %`}`} s={`${d.activo ? "Activo" : "Desactivado"}${d.usos_max ? ` · ${usos}/${d.usos_max} usos` : usos ? ` · ${usos} usos` : ""}`}>
              <Link href={href}>Editar</Link>
              <form action={borrarDescuento}><input type="hidden" name="id" value={d.id} /><Boton clase="" confirma={`¿Eliminar «${d.nombre}»?`}>Eliminar</Boton></form>
            </Tarjeta>
          );
        })}
      </Ordenable>
    </>
  );
}

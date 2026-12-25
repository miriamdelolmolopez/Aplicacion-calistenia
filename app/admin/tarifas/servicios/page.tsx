import Ordenable from "../../../Ordenar";
import Link from "next/link";
import { admin } from "@/lib/yo";
import { tiposServicio } from "@/lib/tiposServicio";
import { Tarjeta } from "../../../ui";
import { Boton } from "../../../Cliente";
import CabTarifas from "../Cab";
import { borrarServicio } from "./acciones";

export default async function Servicios() {
  const { db } = await admin("Tarifas");
  const lista = await tiposServicio(false);
  const { data: usos } = await db.from("tipos_clase").select("servicio_tipo");
  const n = (k: string) => (usos ?? []).filter((u) => u.servicio_tipo === k).length;
  return (
    <>
      <CabTarifas actual="servicios" />
      <p className="gris">Agrupan tus tipos de reserva (grupal presencial, 1-1, online…). Las tarifas e Informes los usan.</p>
      <Link className="b" href="/admin/tarifas/servicios/nuevo" style={{ display: "inline-block", marginBottom: 12 }}>+ Tipo de servicio nuevo</Link>
      <Ordenable clase="" nombres={["Orden normal", "Orden inverso"]}>
      {lista.map((t) => {
        const href = `/admin/tarifas/servicios/${t.clave}`;
        return (
          <Tarjeta key={t.clave} href={href} t={t.nombre} s={`${t.activo ? "" : "Desactivado · "}${n(t.clave)} tipo(s) de reserva`}>
            <Link href={href}>Editar</Link>
            <form action={borrarServicio}><input type="hidden" name="clave" value={t.clave} /><Boton clase="" confirma={`¿Eliminar «${t.nombre}»?`}>Eliminar</Boton></form>
          </Tarjeta>
        );
      })}
      </Ordenable>
    </>
  );
}

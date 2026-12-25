import { admin } from "@/lib/yo";
import Ordenable from "../../../Ordenar";
import Link from "next/link";
import { todasLasFormas } from "@/lib/formasPago";
import { Tarjeta } from "../../../ui";
import { Boton } from "../../../Cliente";
import { borrarForma } from "./acciones";
import CabPagos from "../Cab";

export default async function FormasPago() {
  await admin("Tarifas");
  const formas = await todasLasFormas();
  return (
    <>
      <CabPagos actual="formas" />
      <p className="gris">Son las opciones de «¿Cómo paga?» al registrar un pago. Cambiar un nombre lo cambia también en los pagos antiguos y en los informes.</p>
      <Link className="b" href="/admin/pagos/formas/nueva" style={{ display: "inline-block", marginBottom: 12 }}>+ Forma de pago nueva</Link>
      <Ordenable clase="" nombres={["Orden normal", "Orden inverso"]}>
      {formas.map((f) => (
        <Tarjeta key={f.clave} href={`/admin/pagos/formas/${f.clave}`} t={f.nombre} s={f.activa ? "Activa" : "Desactivada"}>
          <Link href={`/admin/pagos/formas/${f.clave}`}>Editar</Link>
          <form action={borrarForma}><input type="hidden" name="clave" value={f.clave} /><Boton clase="" confirma={`¿Eliminar «${f.nombre}»?`}>Eliminar</Boton></form>
        </Tarjeta>
      ))}
      </Ordenable>
    </>
  );
}

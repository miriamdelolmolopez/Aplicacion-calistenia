import { admin } from "@/lib/yo";
import { titular } from "@/lib/titular";
import { Atras, Campo } from "../../../ui";
import { Boton } from "../../../Cliente";
import { guardarNegocio } from "../acciones";

export default async function Negocio() {
  await admin();
  const t = await titular();
  return (
    <>
      <Atras href="/admin/perfil" t="Mi perfil" />
      <h1>Datos del negocio</h1>
      <p className="gris">Salen como emisor en las facturas. Las facturas ya emitidas no cambian.</p>
      <form action={guardarNegocio} className="tarifa-form">
        <Campo n="nombre" t="Nombre o razón social" v={t.nombre} req />
        <Campo n="nif" t="NIF" v={t.nif} req />
        <Campo n="direccion" t="Dirección" v={t.direccion} />
        <div className="dos"><Campo n="email" t="Correo" v={t.email} /><Campo n="telefono" t="Teléfono" v={t.telefono} /></div>
        <Boton clase="b ancho">Guardar</Boton>
      </form>
    </>
  );
}

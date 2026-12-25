import { admin } from "@/lib/yo";
import { hoy } from "@/lib/dia";
import { Atras } from "../../../ui";
import Alta from "../Alta";
import { huecosFijos } from "@/lib/fijas";
import { descuentosActivos, tarifasActivas, ubicacionesActivas } from "../tarifas";

export default async function ClienteNuevo() {
  await admin("Clientes", "editar");
  const [tarifas, ubicaciones, descuentos] = await Promise.all([tarifasActivas(), ubicacionesActivas(), descuentosActivos()]);
  return (
    <>
      <Atras href="/admin/clientes" t="Clientes" />
      <h1>Cliente nuevo</h1>
      <Alta tarifas={tarifas} hoy={hoy()} descuentos={descuentos} ubicaciones={ubicaciones} huecos={await huecosFijos()} />
    </>
  );
}

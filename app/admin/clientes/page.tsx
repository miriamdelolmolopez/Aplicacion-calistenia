import { admin } from "@/lib/yo";
import { listaClientes } from "@/lib/clientes";
import { clave, euro, fecha, hoy } from "@/lib/dia";
import Alta from "./Alta";
import { descuentosActivos, tarifasActivas, ubicacionesActivas } from "./tarifas";
import Tabla, { type FilaCliente } from "./Tabla";

export default async function Clientes() {
  const { db } = await admin("Clientes");
  await db.rpc("refrescar_bonos"); // así quien ha caducado sale ya como exalumno/a
  const [todos, tarifas, ubicaciones, { data: centrosDe }] = await Promise.all([listaClientes(), tarifasActivas(), ubicacionesActivas(), db.from("cliente_centros").select("user_id, todos, centros")]);
  const suyas = new Map((centrosDe ?? []).map((x) => [x.user_id as string, x.todos ? ubicaciones.map((u) => u.id) : ((x.centros ?? []) as string[])]));
  const dia = (d: string) => fecha(clave(d));
  const filas: FilaCliente[] = todos.map((c) => {
    // Primero la tarifa que está en marcha.
    const b = c.bonos.find((x) => x.estado === "activo") ?? c.bonos[0];
    return {
      id: c.id, nombre: c.nombreCompleto, correo: c.email ?? "", busca: `${c.nombreCompleto} ${c.email} ${c.telefono}`,
      servicio: c.plan, servicios: c.bonos.flatMap((x) => x.tipos_bono?.nombre ?? []),
      duracion: b?.caduca_en ? (b.activo_desde ? `${dia(b.activo_desde)} – ${dia(b.caduca_en)}` : `hasta ${dia(b.caduca_en)}`) : b ? "Sin fecha de fin" : "",
      tipo: c.congelado ? "congelado" : c.rol, deuda: c.deuda ? euro(c.deuda) : "",
      ubicaciones: suyas.get(c.id) ?? [],
    };
  });
  const servicios = [...new Set(filas.flatMap((f) => f.servicios))].sort();
  return (
    <>
      <h1>Clientes</h1>
      <details className="capsula">
        <summary>+ Cliente nuevo</summary>
        <Alta tarifas={tarifas} hoy={hoy()} descuentos={await descuentosActivos()} ubicaciones={ubicaciones} />
      </details>
      <Tabla filas={filas} servicios={servicios} ubicaciones={ubicaciones} />
    </>
  );
}

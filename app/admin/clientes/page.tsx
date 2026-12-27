import Link from "next/link";
import { admin } from "@/lib/yo";
import { fotosDe } from "@/lib/fotos";
import { listaClientes } from "@/lib/clientes";
import { clave, euro, fecha } from "@/lib/dia";
import { ubicacionesActivas } from "./tarifas";
import Tabla, { type FilaCliente } from "./Tabla";

export default async function Clientes() {
  const { db } = await admin("Clientes");
  await db.rpc("refrescar_bonos"); // así quien ha caducado sale ya como exalumno/a
  const [todos, ubicaciones, { data: centrosDe }] = await Promise.all([listaClientes(), ubicacionesActivas(), db.from("cliente_centros").select("user_id, todos, centros")]);
  const suyas = new Map((centrosDe ?? []).map((x) => [x.user_id as string, x.todos ? ubicaciones.map((u) => u.id) : ((x.centros ?? []) as string[])]));
  const dia = (d: string) => fecha(clave(d));
  const fotos = await fotosDe(todos.map((c) => c.id as string));
  const filas: FilaCliente[] = todos.map((c) => {
    // Primero la tarifa que está en marcha.
    const b = c.bonos.find((x) => x.estado === "activo") ?? c.bonos[0];
    return {
      id: c.id, foto: fotos.get(c.id as string) ?? null, nombre: c.nombreCompleto, correo: c.email ?? "", busca: `${c.nombreCompleto} ${c.email} ${c.telefono}`,
      servicio: c.plan, servicios: c.bonos.flatMap((x) => x.tipos_bono?.nombre ?? []),
      duracion: b?.caduca_en ? (b.activo_desde ? `${dia(b.activo_desde)} – ${dia(b.caduca_en)}` : `hasta ${dia(b.caduca_en)}`) : b ? "Sin fecha de fin" : "",
      tipo: c.congelado ? "congelado" : c.rol, deuda: c.deuda ? euro(c.deuda) : "",
      ubicaciones: suyas.get(c.id) ?? [], alta: (c.creado_en as string | null) ?? "",
    };
  });
  const servicios = [...new Set(filas.flatMap((f) => f.servicios))].sort();
  return (
    <>
      <h1>Clientes</h1>
      <Link className="b" href="/admin/clientes/nuevo" style={{ display: "inline-block", marginBottom: 12 }}>+ Cliente nuevo</Link>
      <Link className="b x" href="/admin/clientes/historial" style={{ display: "inline-block", marginBottom: 12, marginLeft: 8 }}>Historial</Link>
      <Tabla filas={filas} servicios={servicios} ubicaciones={ubicaciones} />
    </>
  );
}

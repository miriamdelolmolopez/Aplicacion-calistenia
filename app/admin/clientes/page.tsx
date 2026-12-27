import Link from "next/link";
import { admin } from "@/lib/yo";
import { fotosDe } from "@/lib/fotos";
import { listaClientes } from "@/lib/clientes";
import { clave, euro, fecha, hoy } from "@/lib/dia";
import { ubicacionesActivas } from "./tarifas";
import Tabla, { type FilaCliente } from "./Tabla";
import Paneles from "../Paneles";
import { Bloque, PorMes, PorTipo, ultimos12 } from "../Graficas";
import { TIPOS } from "./tipos";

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
  // Calendario y gráficas de arriba.
  const diaHoy = hoy();
  const meses = ultimos12(diaHoy);
  // En las gráficas solo cuenta quien ha pagado: el alta es el día de su primer pago.
  const { data: cobros } = await db.from("pagos").select("user_id, pagado_en").eq("estado", "pagado").gt("importe_centimos", 0).not("pagado_en", "is", null).order("pagado_en").limit(5000);
  const primero = new Map<string, string>();
  for (const p of cobros ?? []) if (!primero.has(p.user_id as string)) primero.set(p.user_id as string, p.pagado_en as string);
  const pagan = todos.filter((c) => primero.has(c.id as string));
  const altas = pagan.map((c) => clave(primero.get(c.id as string)!));
  const exalumnos = pagan.filter((c) => c.rol === "exalumno").map((c) => c.id as string);
  const { data: viejos } = exalumnos.length ? await db.from("bonos").select("user_id, caduca_en").in("user_id", exalumnos).not("caduca_en", "is", null).lte("caduca_en", new Date().toISOString()).limit(5000) : { data: [] };
  const baja = new Map<string, string>();
  for (const b of viejos ?? []) if (!baja.has(b.user_id as string) || (b.caduca_en as string) > baja.get(b.user_id as string)!) baja.set(b.user_id as string, b.caduca_en as string);
  const bajas = [...baja.values()].map((x) => clave(x));
  const cuenta = (l: string[]) => meses.map((m) => l.filter((x) => x.startsWith(m)).length);
  const suma = (l: number[]) => l.reduce((a, b) => a + b, 0);
  const porTipo = Object.entries(TIPOS).map(([v, [texto]]) => ({ texto, n: filas.filter((f) => f.tipo === v).length, color: ({ alumno: "#15803d", invitado: "#a16207", exalumno: "#b91c1c", congelado: "#6b7280" } as Record<string, string>)[v] })).filter((x) => x.n);
  const porServicio = ([["grupal", "Grupal"], ["individual", "Individual"], ["online", "Online"]] as const).map(([v, texto]) => ({ texto, n: pagan.filter((c) => c.bonos.some((b) => b.servicio === v && b.estado === "activo" && !/^(Prueba gratuita|Regalo) ·/.test(b.tipos_bono?.nombre ?? ""))).length }));
  const graficas = (
    <>
      <p className="g-nota">Altas, bajas y servicios cuentan solo a personas que han pagado.</p>
      <Bloque titulo="Altas por mes" nota={`Últimos 12 meses: ${suma(cuenta(altas))} altas. En total han pagado ${pagan.length} personas.`}><PorMes meses={meses} valores={cuenta(altas)} /></Bloque>
      <Bloque titulo="Por tipo de cliente"><PorTipo filas={porTipo} /></Bloque>
      <Bloque titulo="Por servicio"><PorTipo filas={porServicio} /></Bloque>
      <Bloque titulo="Bajas por mes (exalumnos/as)" nota={`Últimos 12 meses: ${suma(cuenta(bajas))} bajas. Cuenta el día en que caducó su último bono.`}><PorMes meses={meses} valores={cuenta(bajas)} /></Bloque>
    </>
  );
  return (
    <>
      <h1>Clientes</h1>
      <Link className="b" href="/admin/clientes/nuevo" style={{ display: "inline-block", marginBottom: 12 }}>+ Cliente nuevo</Link>
      <Link className="b x" href="/admin/clientes/historial" style={{ display: "inline-block", marginBottom: 12, marginLeft: 8 }}>Historial</Link>
      <Tabla antes={<Paneles fechas={altas} hoy={diaHoy} cosa={["cliente", "clientes"]} explica="Solo cuentan personas que han pagado, el día de su primer pago." graficas={graficas} />} filas={filas} servicios={servicios} ubicaciones={ubicaciones} />
    </>
  );
}

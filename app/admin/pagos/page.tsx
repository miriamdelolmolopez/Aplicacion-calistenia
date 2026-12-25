import Link from "next/link";
import { admin, puede } from "@/lib/yo";
import { listaClientes } from "@/lib/clientes";
import { descuentosActivos, tarifasActivas } from "../clientes/tarifas";
import { huecosFijos } from "@/lib/fijas";
import NuevoPago from "./Nuevo";
import { clave, euro, fecha, hora, hoy } from "@/lib/dia";
import Fechas from "./Fechas";
import { nombresFormas } from "@/lib/formasPago";
import Ordenable from "../../Ordenar";
import Buscar from "../equipo/Buscar";
import Cobrar from "./Cobrar";
import CabPagos from "./Cab";
import Avatar from "../../Avatar";
import { fotosDe } from "@/lib/fotos";

type Pago = { id: string; user_id: string | null; importe_centimos: number; metodo: string; estado: string; creado_en: string; pagado_en: string | null; vence_en: string | null; cuota_n: number | null; cuotas_total: number | null; es_matricula: boolean; persona_nombre: string | null; profiles: { nombre: string | null; apellidos: string | null; email: string | null } | null; bonos: { tipos_bono: { nombre: string } | null } | null };

export default async function Pagos({ searchParams }: PageProps<"/admin/pagos">) {
  const sp = await searchParams;
  const esDia = (x: unknown) => (typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : "");
  const desde = esDia(sp.desde);
  const hasta = esDia(sp.hasta);
  const enFechas = (p: Pago) => { const d = clave((p.pagado_en ?? p.vence_en ?? p.creado_en) as string); return (!desde || d >= desde) && (!hasta || d <= hasta); };
  const q = await admin("Clientes");
  await q.db.rpc("renovar_suscripciones");
  const [{ data }, formas] = await Promise.all([
    q.db.from("pagos").select("id, user_id, importe_centimos, metodo, estado, creado_en, pagado_en, vence_en, cuota_n, cuotas_total, es_matricula, persona_nombre, profiles!pagos_user_id_fkey(nombre, apellidos, email), bonos!pagos_bono_id_fkey(tipos_bono(nombre))").neq("estado", "anulado").order("creado_en", { ascending: false }).limit(1000),
    nombresFormas(),
  ]);
  // Quien solo lleva sus clientes ve únicamente sus pagos.
  const pagos = ((data ?? []) as unknown as Pago[]).filter((p) => q.esAdmin || !q.equipo?.soloSusClientes || (!!p.user_id && q.equipo.clientes.has(p.user_id)));
  const nombre = (p: Pago) => [p.profiles?.nombre, p.profiles?.apellidos].filter(Boolean).join(" ") || p.profiles?.email || p.persona_nombre || "Cliente borrado/a";
  const edita = puede(q, "Clientes", "editar");
  const personas = edita ? (await listaClientes()).filter((c) => q.esAdmin || !q.equipo?.soloSusClientes || q.equipo.clientes.has(c.id)).map((c) => ({ id: c.id as string, nombre: c.nombreCompleto })) : [];
  const ahora = hora(new Date().toISOString());
  // Toda la tarjeta se puede pulsar: abre el pago para editarlo.
  const abrir = (p: Pago) => edita && <Link className="cubre" href={`/admin/pagos/${p.id}`} aria-label={`Editar el pago de ${nombre(p)}`} />;
  const pendientes = pagos.filter((p) => p.estado === "pendiente" && enFechas(p));
  const cobrados = pagos.filter((p) => p.estado === "pagado" && enFechas(p)).sort((a, b) => (b.pagado_en ?? b.creado_en).localeCompare(a.pagado_en ?? a.creado_en));
  const fotos = await fotosDe(pagos.map((p) => p.user_id));
  const datos = (p: Pago, detalle: string) => (<>
    <Avatar nombre={nombre(p)} url={p.user_id ? fotos.get(p.user_id) : null} />
    <div style={{ flex: 1, minWidth: 0 }}>
      <b>{nombre(p)} · {euro(p.importe_centimos)}</b>
      <small>{p.es_matricula ? "Matrícula · " : ""}{p.bonos?.tipos_bono?.nombre ?? "Pago"} · {detalle}</small>
    </div>
  </>);
  return (
    <>
      <CabPagos actual="pagos" />
      {edita && <NuevoPago personas={personas} tarifas={await tarifasActivas()} hoy={hoy()} descuentos={await descuentosActivos()} huecos={await huecosFijos()} />}
      <Buscar que="por nombre o tarifa" />
      <Fechas desde={desde} hasta={hasta} quitar="/admin/pagos" />
      <h2>Pendientes de cobrar · {euro(pendientes.reduce((s, p) => s + p.importe_centimos, 0))}</h2>
      <div className="lista">
        {pendientes.map((p) => (
          <div className="fila pulsable" key={p.id} data-busca="">
            {abrir(p)}
            {datos(p, p.vence_en ? `${p.cuotas_total && p.cuotas_total > 1 ? `cuota ${p.cuota_n} de ${p.cuotas_total} · ` : ""}vence el ${fecha(p.vence_en)}` : `pendiente desde el ${fecha(p.creado_en)}`)}
            {edita && p.user_id && <Cobrar persona={p.user_id} id={p.id} importe={p.importe_centimos} hoy={hoy()} ahora={ahora} desde="pagos" />}
          </div>
        ))}
        {!pendientes.length && <div className="fila"><small>Nada pendiente</small></div>}
      </div>
      <Ordenable antes={<h2>Cobrados</h2>}>
        {cobrados.map((p) => (
          <div className="fila pulsable" key={p.id} data-busca="">
            {abrir(p)}
            {datos(p, `${fecha(p.pagado_en ?? p.creado_en)} · ${formas[p.metodo] ?? p.metodo}`)}
            <a className="pill arriba igual" href={`/pagos/recibo/${p.id}`}>Recibo</a>
          </div>
        ))}
        {!cobrados.length && <div className="fila"><small>{desde || hasta ? "Sin cobros en esas fechas" : "Sin cobros todavía"}</small></div>}
      </Ordenable>
    </>
  );
}

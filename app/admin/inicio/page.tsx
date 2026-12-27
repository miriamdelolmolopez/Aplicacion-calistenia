import { redirect } from "next/navigation";
import { puede, yo } from "@/lib/yo";
import { createAdminClient } from "@/lib/supabase/admin";
import { clave, diaLargo, euro, fecha, hora, hoy, mas } from "@/lib/dia";
import { leadsNuevos } from "@/lib/leadsNuevos";
import { listaClientes } from "@/lib/clientes";
import { instanteMadrid } from "@/lib/fechas";
import Agenda, { type Cita } from "./Agenda";
import Tarjetas, { type Tarjeta } from "./Tarjetas";
import { Fila, Lista } from "../../ui";

type Clase = { id: string; empieza_en: string; estado: string; plazas: number; tipos_clase: { nombre: string } | null; reservas: { user_id: string | null; persona_nombre: string | null; estado: string }[] };
type Persona = { id: string; nombre: string | null; apellidos: string | null };

// Primera pantalla de gestión: resumen, clases de hoy, cumpleaños, bonos a caducar, pagos pendientes y leads nuevos.
// Cada bloque sale solo si la cuenta tiene acceso a esa sección.
export default async function InicioGestion() {
  const q = await yo();
  if (!q.esAdmin && !q.equipo) redirect("/inicio");
  const db = createAdminClient();
  const dia = hoy();
  const suyo = (persona: string | null) => q.esAdmin || !q.equipo?.soloSusClientes || (!!persona && q.equipo.clientes.has(persona));
  const [verClases, verPagos, verLeads, verClientes] = [puede(q, "Reservas"), puede(q, "Pagos"), puede(q, "Leads"), puede(q, "Clientes")];
  const inicioMes = instanteMadrid(`${dia.slice(0, 8)}01`, "00:00")!.toISOString();

  const [clases, pagos, leads] = await Promise.all([
    verClases
      ? db.from("sesiones_clase").select("id, empieza_en, estado, plazas, tipos_clase(nombre), reservas(user_id, persona_nombre, estado)")
          .gte("empieza_en", `${mas(dia, -1)}T00:00:00Z`).lt("empieza_en", `${mas(dia, 2)}T00:00:00Z`).order("empieza_en")
          .then((r) => ((r.data ?? []) as unknown as Clase[]).filter((c) => clave(c.empieza_en) === dia && c.estado !== "cancelada"))
      : [],
    verPagos
      ? db.from("pagos").select("id, user_id, persona_nombre, importe_centimos, vence_en").eq("estado", "pendiente").order("vence_en", { nullsFirst: false }).limit(500)
          .then((r) => (r.data ?? []).filter((p) => suyo(p.user_id)))
      : [],
    verLeads ? leadsNuevos() : [],
  ]);

  // Cobrado neto del mes: lo cobrado que no se ha devuelto (un pago devuelto deja de estar «pagado»).
  const cobros = verPagos
    ? ((await db.from("pagos").select("id, user_id, persona_nombre, importe_centimos, pagado_en").eq("estado", "pagado").gte("pagado_en", inicioMes).order("pagado_en", { ascending: false }).limit(1000)).data ?? []).filter((p) => suyo(p.user_id))
    : [];
  const cobrado = cobros.reduce((n, p) => n + (p.importe_centimos as number), 0);

  const ids = [...new Set([...clases.flatMap((c) => c.reservas.map((r) => r.user_id)), ...pagos.map((p) => p.user_id as string | null), ...cobros.map((p) => p.user_id as string | null)].filter((x): x is string => !!x))];
  const { data: gente } = ids.length ? await db.from("profiles").select("id, nombre, apellidos").in("id", ids) : { data: [] };
  const nombres = new Map(((gente ?? []) as Persona[]).map((p) => [p.id, [p.nombre, p.apellidos].filter(Boolean).join(" ")]));
  const nombre = (id: string | null, otro: string | null) => (id && nombres.get(id)) || otro || "Sin nombre";
  const total = pagos.reduce((n, p) => n + (p.importe_centimos as number), 0);

  if (verClientes) await db.rpc("refrescar_bonos");
  const clientes = verClientes ? await listaClientes() : [];
  const activos = clientes.filter((c) => c.rol === "alumno" && !c.congelado);
  const porId = new Map(clientes.map((c) => [c.id, c]));

  // Cumpleaños (la próxima vez que toca) y bonos con fecha de caducidad.
  const anio = Number(dia.slice(0, 4));
  const { data: nacidos } = verClientes ? await db.from("profiles").select("id, fecha_nacimiento").not("fecha_nacimiento", "is", null).limit(5000) : { data: [] };
  const cumples: Cita[] = (nacidos ?? []).flatMap((n) => {
    const c = porId.get(n.id as string);
    if (!c || c.rol !== "alumno") return [];
    const [na, md] = [Number(String(n.fecha_nacimiento).slice(0, 4)), String(n.fecha_nacimiento).slice(5, 10)];
    const toca = `${anio}-${md}` < dia ? anio + 1 : anio;
    return [{ id: c.id, fecha: `${toca}-${md}`, nace: na, nombre: c.nombreCompleto, detalle: "", href: `/admin/clientes/${c.id}` }];
  });
  const caducan: Cita[] = clientes.flatMap((c) =>
    c.bonos.filter((b) => b.estado === "activo" && b.caduca_en).map((b, i) => ({
      id: `${c.id}-${i}`, fecha: clave(b.caduca_en!), nombre: c.nombreCompleto,
      detalle: `${b.tipos_bono?.nombre ?? "Bono"}${b.servicio === "online" ? "" : ` · quedan ${b.clases_restantes}`}`, href: `/admin/clientes/${c.id}?v=pagos`,
    })));

  const ficha = (id: string | null) => (id ? `/admin/clientes/${id}?v=pagos` : "/admin/pagos");
  const tarjetas: Tarjeta[] = [
    ...(verPagos ? [{ texto: "Cobrado neto este mes", valor: euro(cobrado), filas: cobros.filter((p) => p.importe_centimos).map((p) => ({ id: p.id as string, t: nombre(p.user_id, p.persona_nombre), s: fecha(p.pagado_en as string), d: euro(p.importe_centimos as number), href: ficha(p.user_id as string | null) })) }] : []),
    ...(verClientes ? [{ texto: "Alumnos/as activos/as", valor: String(activos.length), filas: activos.map((c) => ({ id: c.id as string, t: c.nombreCompleto, href: `/admin/clientes/${c.id}` })).sort((x, y) => x.t.localeCompare(y.t, "es")) }] : []),
    ...(verPagos ? [{ texto: "Pendiente de cobro", valor: euro(total), filas: pagos.map((p) => ({ id: p.id as string, t: nombre(p.user_id, p.persona_nombre), s: p.vence_en ? `Vence ${fecha(p.vence_en)}` : "Sin fecha", d: euro(p.importe_centimos as number), href: ficha(p.user_id as string | null) })) }] : []),
    ...(verLeads ? [{ texto: "Leads nuevos", valor: String(leads.length), filas: leads.map((l) => ({ id: l.id, t: [l.nombre, l.apellidos].filter(Boolean).join(" "), s: fecha(l.llegada_en), href: `/admin/leads/${l.id}` })) }] : []),
  ];

  return (
    <>
      <h1>Hola, {q.nombre.split(" ")[0]}</h1>
      <p className="gris">{diaLargo(new Date().toISOString())}</p>
      <Tarjetas tarjetas={tarjetas} />
      {verClases && (
        <>
          <h2>Clases de hoy</h2>
          <Lista vacio="Hoy no hay clases">
            {clases.map((c) => {
              const van = c.reservas.filter((r) => r.estado === "reservada");
              return <Fila key={c.id} href={`/admin/reservas?c=${c.id}`} t={`${hora(c.empieza_en)} · ${c.tipos_clase?.nombre ?? "Clase"}`} s={van.map((r) => nombre(r.user_id, r.persona_nombre)).join(", ") || "Sin reservas todavía"} d={<span className="pill">{van.length}/{c.plazas}</span>} />;
            })}
          </Lista>
        </>
      )}
      {verClientes && (
        <div className="ag-dos">
          <div><Agenda titulo="Cumpleaños" citas={cumples} hoy={dia} hasta={mas(dia, 30)} vacio="Ningún cumpleaños en los próximos 30 días" /></div>
          <div><Agenda titulo="Bonos a caducar" citas={caducan} hoy={dia} hasta={mas(dia, 30)} vacio="Ningún bono caduca en los próximos 30 días" /></div>
        </div>
      )}
      {verPagos && (
        <>
          <h2>Pagos pendientes{pagos.length ? ` · ${pagos.length} · ${euro(total)}` : ""}</h2>
          <Lista vacio="No hay pagos pendientes">
            {pagos.slice(0, 5).map((p) => <Fila key={p.id} href="/admin/pagos" t={nombre(p.user_id, p.persona_nombre)} s={p.vence_en ? `Vence ${fecha(p.vence_en)}` : "Sin fecha"} d={<span className="pill am">{euro(p.importe_centimos)}</span>} />)}
            {pagos.length > 5 && <Fila key="mas" href="/admin/pagos" t={`Ver los ${pagos.length}`} />}
          </Lista>
        </>
      )}
      {verLeads && (
        <>
          <h2>Leads nuevos{leads.length ? ` · ${leads.length}` : ""}</h2>
          <Lista vacio="No hay leads nuevos">
            {leads.slice(0, 5).map((l) => <Fila key={l.id} href={`/admin/leads/${l.id}`} t={[l.nombre, l.apellidos].filter(Boolean).join(" ")} s={fecha(l.llegada_en)} />)}
            {leads.length > 5 && <Fila key="mas" href="/admin/leads" t="Ver todos" />}
          </Lista>
        </>
      )}
    </>
  );
}

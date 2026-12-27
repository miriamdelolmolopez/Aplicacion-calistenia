import { redirect } from "next/navigation";
import { puede, yo } from "@/lib/yo";
import { createAdminClient } from "@/lib/supabase/admin";
import { clave, diaLargo, euro, fecha, hora, hoy, mas } from "@/lib/dia";
import { duenoDeLeads } from "../leads/datos";
import { Fila, Lista } from "../../ui";

type Clase = { id: string; empieza_en: string; estado: string; plazas: number; tipos_clase: { nombre: string } | null; reservas: { user_id: string | null; persona_nombre: string | null; estado: string }[] };
type Persona = { id: string; nombre: string | null; apellidos: string | null };

// Primera pantalla de gestión: las clases de hoy, los pagos pendientes y los leads nuevos.
// Cada bloque sale solo si la cuenta tiene acceso a esa sección.
export default async function InicioGestion() {
  const q = await yo();
  if (!q.esAdmin && !q.equipo) redirect("/inicio");
  const db = createAdminClient();
  const dia = hoy();
  const suyo = (persona: string | null) => q.esAdmin || !q.equipo?.soloSusClientes || (!!persona && q.equipo.clientes.has(persona));
  const [verClases, verPagos, verLeads] = [puede(q, "Reservas"), puede(q, "Pagos"), puede(q, "Leads")];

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
    verLeads
      ? duenoDeLeads().then(async (dueno) => {
          const { data: primero } = await db.from("leads_estados").select("id").eq("entrenador_id", dueno).order("orden").limit(1).maybeSingle();
          if (!primero) return [];
          const { data } = await db.from("leads").select("id, nombre, apellidos, llegada_en").eq("entrenador_id", dueno).eq("estado_id", primero.id).order("llegada_en", { ascending: false }).limit(200);
          return data ?? [];
        })
      : [],
  ]);

  const ids = [...new Set([...clases.flatMap((c) => c.reservas.map((r) => r.user_id)), ...pagos.map((p) => p.user_id as string | null)].filter((x): x is string => !!x))];
  const { data: gente } = ids.length ? await db.from("profiles").select("id, nombre, apellidos").in("id", ids) : { data: [] };
  const nombres = new Map(((gente ?? []) as Persona[]).map((p) => [p.id, [p.nombre, p.apellidos].filter(Boolean).join(" ")]));
  const nombre = (id: string | null, otro: string | null) => (id && nombres.get(id)) || otro || "Sin nombre";
  const total = pagos.reduce((n, p) => n + (p.importe_centimos as number), 0);

  return (
    <>
      <h1>Hola, {q.nombre.split(" ")[0]}</h1>
      <p className="gris">{diaLargo(new Date().toISOString())}</p>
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

import { admin } from "@/lib/yo";
import Cab from "../Cab";
import ListaCambios, { type Cambio } from "../../ListaCambios";

const dia = (x: unknown) => (typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : "");

// Solo la cuenta Superadmin.
export default async function Historial({ searchParams }: PageProps<"/admin/equipo/historial">) {
  const { db } = await admin();
  const sp = await searchParams;
  const autor = typeof sp.quien === "string" && /^[0-9a-f-]{36}$/i.test(sp.quien) ? sp.quien : "";
  const desde = dia(sp.desde);
  const hasta = dia(sp.hasta);
  // Aquí solo sale lo que hace el equipo; lo que hacen los clientes está en Clientes → Historial.
  const { data: equipo } = await db.from("profiles").select("id, nombre, email").in("rol", ["admin", "coach"]).order("nombre");
  let consulta = db.from("registro_cambios").select("*").in("autor_id", (equipo ?? []).map((p) => p.id as string)).order("creado_en", { ascending: false }).limit(200);
  if (autor) consulta = consulta.eq("autor_id", autor);
  // Un día de margen en la consulta y luego se ajusta al día de Madrid.
  if (desde) consulta = consulta.gte("creado_en", new Date(Date.parse(desde) - 86400000).toISOString());
  if (hasta) consulta = consulta.lt("creado_en", new Date(Date.parse(hasta) + 2 * 86400000).toISOString());
  const { data } = await consulta;
  const diaMadrid = (d: string) => new Date(d).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
  const cambios = ((data ?? []) as Cambio[]).filter((c) => (!desde || diaMadrid(c.creado_en) >= desde) && (!hasta || diaMadrid(c.creado_en) <= hasta));
  return (
    <>
      <Cab actual="historial" />
      <form className="filtros" action="/admin/equipo/historial">
        <label className="c">Persona<select name="quien" defaultValue={autor}><option value="">Todas</option>{(equipo ?? []).map((p) => <option key={p.id} value={p.id}>{p.nombre || p.email}</option>)}</select></label>
        <div className="dos">
          <label className="c">Desde<input type="date" name="desde" defaultValue={desde} /></label>
          <label className="c">Hasta<input type="date" name="hasta" defaultValue={hasta} /></label>
        </div>
        <button className="b s">Filtrar</button>
      </form>
      <ListaCambios cambios={cambios} />
    </>
  );
}

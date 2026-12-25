import { aTiempo, UNIDADES, type AjustesRes, type ClaveRes } from "@/lib/config-reservas";
import { createAdminClient } from "@/lib/supabase/admin";

const num = (k: ClaveRes, t: string, v: AjustesRes | null, g: AjustesRes, min = 0) => (
  <label className="c" key={k}>{t}<input type="number" name={k} min={min} defaultValue={v?.[k] ?? ""} placeholder={g[k] != null ? String(g[k]) : "—"} /></label>
);
// Un tiempo con número y unidad (segundos, minutos, horas o días).
const tiempo = (k: ClaveRes, t: string, v: AjustesRes | null, g: AjustesRes) => {
  const [n, u] = aTiempo(k, v?.[k]);
  const [gn, gu] = aTiempo(k, g[k]);
  return (
    <div className="c tiempo" key={k}>{t}
      <div><input type="number" name={k} min={0} aria-label={t} defaultValue={n} placeholder={gn === "" ? "—" : String(gn)} />
        <select name={k + "_u"} aria-label={`${t}: unidad`} defaultValue={n === "" ? gu : u}>{UNIDADES.map(([x, y]) => <option key={x} value={x}>{y}</option>)}</select></div>
    </div>
  );
};
const opcion = (k: ClaveRes, t: string, v: AjustesRes | null, g: AjustesRes, o: [string, string][]) => (
  <label className="c" key={k}>{t}
    <select name={k} defaultValue={String(v?.[k] ?? g[k] ?? o[0][0])}>
      {o.map(([x, y]) => <option key={x} value={x}>{y}</option>)}
    </select>
  </label>
);

// Los mismos ajustes están en cada tipo de reserva y en cada clase (que puede cambiarlos). En blanco = como su tipo.
export type Extras = { duracion: number | null; gduracion: number; online: boolean; enlace: string };
export default async function AjustesClase({ v, g, general = false, ubi = null, gubi = "", coach = null, extra }: { v: AjustesRes | null; g: AjustesRes; general?: boolean; ubi?: string | null; gubi?: string; coach?: string | null; extra?: Extras }) {
  const db = createAdminClient();
  const [{ data: lugares }, { data: equipo }] = await Promise.all([
    db.from("centros").select("nombre").eq("activo", true).order("nombre"),
    general ? Promise.resolve({ data: [] as { id: string; nombre: string }[] }) : db.from("profiles").select("id, nombre").or("rol.eq.admin,es_coach.eq.true").order("nombre"),
  ]);
  const nombres = (lugares ?? []).map((l) => l.nombre as string);
  if (ubi && !nombres.includes(ubi)) nombres.push(ubi);
  return (
    <>
      {!general && <p><small>En blanco, se queda como en su tipo de reserva (se ve en gris).</small></p>}
      {extra && <>
        <label className="c">Duración (minutos)<input type="number" name="duracion_min" min={5} max={600} defaultValue={extra.duracion ?? ""} placeholder={String(extra.gduracion)} /></label>
        <label className="onoff clase-online"><input type="checkbox" name="online" defaultChecked={extra.online} /><i aria-hidden="true" />Clase online</label>
        <label className="c solo-online">Enlace de videollamada<input type="url" name="enlace" maxLength={300} placeholder="https://meet.google.com/…" defaultValue={extra.enlace} /></label>
      </>}
      <label className="c">Ubicación
        <select name="ubicacion" defaultValue={ubi ?? ""}>
          <option value="">{general ? "Sin ubicación" : gubi ? `Como su tipo (${gubi})` : "Sin ubicación"}</option>
          {nombres.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      {!general && <label className="c">Entrenador/a
        <select name="coach_id" defaultValue={coach ?? ""}>
          <option value="">Sin asignar</option>
          {(equipo ?? []).map((m) => <option key={m.id as string} value={m.id as string}>{(m.nombre as string) || "Sin nombre"}</option>)}
        </select>
      </label>}
      <h2>Plazas</h2>
      <div className="dos">{num("plazas", "Totales", v, g, 1)}{num("plazas_prueba", "Para invitados/as", v, g)}</div>
      <div className="dos">{num("minimo_personas", "Mínimo de personas", v, g)}{tiempo("minimo_horas", "Cancelar si no llega, antes de", v, g)}</div>
      <h2>Reservar</h2>
      <div className="dos">{tiempo("cancelacion_horas", "Anulación antes de", v, g)}{tiempo("cierre_min", "Cierre de inscripción antes de", v, g)}</div>
      <div className="dos">{tiempo("reserva_dias_max", "Reservar con antelación máxima de", v, g)}</div>
      <div className="espera">
        <h2>Lista de espera</h2>
        {opcion("espera_activa", "¿Hay lista de espera?", v, g, [["1", "Sí"], ["0", "No"]])}
        <div className="sub">
          {opcion("espera_auto", "Cuando se libera una plaza", v, g, [["0", "Se ofrece a las personas por orden"], ["1", "Se apunta sola a la primera persona"]])}
          <div className="dos">{tiempo("espera_minutos", "Tiempo para aceptar", v, g)}{tiempo("espera_hasta_horas", "Ofrecer hasta, antes de", v, g)}</div>
        </div>
      </div>
    </>
  );
}

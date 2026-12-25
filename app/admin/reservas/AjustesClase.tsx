import { aTiempo, UNIDADES, type AjustesRes, type ClaveRes } from "@/lib/config-reservas";
import { createAdminClient } from "@/lib/supabase/admin";
import { DIAS } from "./dias";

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
const opcion = (k: ClaveRes, t: string, v: AjustesRes | null, g: AjustesRes, general: boolean, o: [string, string][]) => (
  <label className="c" key={k}>{t}
    <select name={k} defaultValue={v?.[k] != null ? String(v[k]) : general ? String(g[k] ?? o[0][0]) : ""}>
      {!general && <option value="">Como su tipo de reserva</option>}
      {o.map(([x, y]) => <option key={x} value={x}>{y}</option>)}
    </select>
  </label>
);

// Los mismos ajustes están en cada tipo de reserva y en cada clase (que puede cambiarlos). En blanco = como su tipo.
export default async function AjustesClase({ v, g, general = false, ubi = null, gubi = "", coach = null }: { v: AjustesRes | null; g: AjustesRes; general?: boolean; ubi?: string | null; gubi?: string; coach?: string | null }) {
  const db = createAdminClient();
  const [{ data: lugares }, { data: equipo }] = await Promise.all([
    db.from("centros").select("nombre").eq("activo", true).order("nombre"),
    general ? Promise.resolve({ data: [] as { id: string; nombre: string }[] }) : db.from("profiles").select("id, nombre").or("rol.eq.admin,es_coach.eq.true").order("nombre"),
  ]);
  const nombres = (lugares ?? []).map((l) => l.nombre as string);
  if (ubi && !nombres.includes(ubi)) nombres.push(ubi);
  const min = v?.apertura_min;
  return (
    <>
      {!general && <p><small>En blanco, se queda como en su tipo de reserva (se ve en gris).</small></p>}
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
      <details>
        <summary>Abrir cada semana en un día fijo</summary>
        <div className="dos">
          <label className="c">Día<select name="apertura_dia" defaultValue={v?.apertura_dia != null ? String(v.apertura_dia) : ""}><option value="">Sin día fijo</option>{DIAS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select></label>
          <label className="c">Hora<input type="time" name="apertura_hora" defaultValue={min != null ? `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}` : ""} /></label>
        </div>
      </details>
      <div className="espera">
        <h2>Lista de espera</h2>
        {opcion("espera_activa", "¿Hay lista de espera?", v, g, general, [["1", "Sí"], ["0", "No"]])}
        <div className="sub">
          {opcion("espera_auto", "Cuando se libera una plaza", v, g, general, [["0", "Se ofrece a las personas por orden"], ["1", "Se apunta sola a la primera persona"]])}
          <div className="dos">{tiempo("espera_minutos", "Tiempo para aceptar", v, g)}{tiempo("espera_hasta_horas", "Ofrecer hasta, antes de", v, g)}</div>
        </div>
      </div>
    </>
  );
}

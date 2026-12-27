import { huecoDeClase } from "@/lib/fijas";
import Link from "next/link";
import { admin } from "@/lib/yo";
import { listaClientes } from "@/lib/clientes";
import { fotosDe } from "@/lib/fotos";
import Avatar from "../../Avatar";
import { instanteMadrid } from "@/lib/fechas";
import { clave, diaLargo, hoy, hora, lunes, mas } from "@/lib/dia";
import { Atras } from "../../ui";
import { Boton } from "../../Cliente";
import * as a from "./acciones";
import { Chincheta, Persona, Reloj, Ubicacion } from "./Iconos";
import { DIAS } from "./dias";
import { MOTIVOS, motivosPropios } from "@/lib/motivos";
import type { Tipo } from "./tipo";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const L7 = ["L", "M", "X", "J", "V", "S", "D"];
const finDe = (iso: string, min: number) => hora(new Date(Date.parse(iso) + min * 60000).toISOString());

export function Ocupacion({ n, plazas }: { n: number; plazas: number }) {
  const p = plazas ? Math.round((n / plazas) * 100) : 0;
  return <div className="ocup"><b>{n}/{plazas}</b><div className="barra"><i style={{ width: `${Math.min(100, p)}%` }} /></div><span>{p}%</span></div>;
}

export default async function Reservas({ tipos, dia, vista, cid }: { tipos: Tipo[]; dia: string; vista: string; cid: string }) {
  const { db } = await admin("Reservas");
  const tipoDe = (id: string) => tipos.find((t) => t.id === id);
  const base = `/admin/reservas?v=reservas`;

  if (cid) {
    const { data: c } = await db.from("sesiones_clase").select("*").eq("id", cid).maybeSingle();
    if (!c) return <><Atras href={`${base}&d=${dia}`} /><p className="centro"><small>Esa clase ya no existe.</small></p></>;
    const t = tipoDe(c.tipo_id);
    const dur = Number(c.duracion_min ?? t?.duracion_min ?? 60);
    const [{ data: link }, propios] = await Promise.all([db.from("clase_enlaces").select("enlace").eq("sesion_id", c.id).maybeSingle(), motivosPropios(db)]);
    const r = `v=reservas&d=${dia}&c=${c.id}`;
    const [{ data: apuntados }, { data: espera }, clientes, { data: fuera }] = await Promise.all([
      db.from("reservas").select("id, user_id, persona_nombre, es_prueba, cupo, asistencia").eq("sesion_id", c.id).eq("estado", "reservada").order("creado_en"),
      db.from("lista_espera").select("*").eq("sesion_id", c.id).order("creado_en"),
      listaClientes(),
      db.from("reservas").select("id, user_id, persona_nombre, estado, clase_devuelta").eq("sesion_id", c.id).neq("estado", "reservada").order("cancelada_en", { ascending: false }),
    ]);
    const nombre = new Map(clientes.map((x) => [x.id, x.nombreCompleto]));
    const fotos = await fotosDe([...(apuntados ?? []), ...(fuera ?? []), ...(espera ?? [])].map((x) => x.user_id));
    const cara = (id: string | null, quienEs: string) => <Avatar nombre={quienEs} url={id ? fotos.get(id) : null} />;
    const oculto = <><input type="hidden" name="r" value={r} /><input type="hidden" name="sesion" value={c.id} /></>;
    // Las plazas fijas de esta hora, según la plantilla publicada.
    const hueco = c.estado === "programada" ? await huecoDeClase(db, c) : null;
    const { data: fijas } = hueco ? await db.from("plantilla_fijas").select("id, user_id").match({ plantilla_id: hueco.plantilla_id, tipo_id: hueco.tipo_id, dia_semana: hueco.dia_semana, hora: hueco.hora }) : { data: null };
    const perfil = (id: string | null) => (id ? <Link href={`/admin/clientes/${id}`}>Ver perfil</Link> : null);
    const presentes = (apuntados ?? []).filter((x) => x.asistencia !== "no_asistio");
    const faltaron = (apuntados ?? []).filter((x) => x.asistencia === "no_asistio");
    const n = presentes.length;
    // Cada persona sale una sola vez: si ya está apuntada otra vez, no aparece como cancelada ni anulada; y de varias bajas, solo la última.
    const vistas = new Set((apuntados ?? []).map((x) => x.user_id).filter(Boolean));
    const ultimas = (fuera ?? []).filter((x) => {
      if (!x.user_id) return true;
      if (vistas.has(x.user_id)) return false;
      vistas.add(x.user_id);
      return true;
    });
    const sin = ultimas.filter((x) => !x.clase_devuelta);
    const con = ultimas.filter((x) => x.clase_devuelta);
    const desc = typeof t?.descripcion === "string" ? t.descripcion : "";
    const ubi = (typeof c.ubicacion === "string" && c.ubicacion) || (typeof t?.ubicacion === "string" ? t.ubicacion : "");
    const empezada = c.empieza_en < new Date().toISOString();
    const aviso = empezada ? "Esta clase ya ha empezado. ¿Apuntar de todas formas?" : undefined;
    return (
      <>
        <Atras href={`${base}&d=${dia}`} />
        <h1>Detalles de la clase</h1>
        <div className="titulo">{t?.nombre ?? "Clase"}</div>
        {desc && <p><small>{desc}</small></p>}
        {c.estado === "cancelada" && <p><span className="pill mal">Cancelada</span> {c.motivo_cancelacion ? `Motivo: ${c.motivo_cancelacion}` : "Sin motivo indicado"}</p>}
        {c.estado === "programada" && <Link className="b x" href={`/admin/reservas?v=horarios&e=${c.id}`}>Editar clase</Link>}
        <div className="datos">
          <div><Reloj />{diaLargo(c.empieza_en)} · {hora(c.empieza_en)} · {dur} minutos</div>
          {ubi && <div><Ubicacion />{ubi}</div>}
          {c.online && <div><span className="pill">Online</span>{link ? <a className="pill" href={link.enlace as string} target="_blank" rel="noreferrer">Abrir videollamada</a> : <small>Sin enlace todavía</small>}</div>}
          <div><Persona />{n}/{c.plazas} plazas <Ocupacion n={n} plazas={c.plazas} /></div>
        </div>

        <div className="cabsec"><h2>Participantes ({n})</h2>
          {c.estado === "programada" && (
            <details className="capsula"><summary>+ Añadir participante</summary>
              <form action={a.apuntar} className="linea" style={{ marginTop: 8 }}>{oculto}<select className="in" name="persona" aria-label="Persona"><option value="">Elige una persona…</option>{clientes.filter((x) => (x.rol === "alumno" || x.bonos.length > 0) && !apuntados?.some((y) => y.user_id === x.id)).map((x) => <option key={x.id} value={x.id}>{x.nombreCompleto}</option>)}</select><Boton clase="b" confirma={aviso}>Añadir</Boton></form>
            </details>
          )}
        </div>
        {!n && <p><small>Nadie apuntado</small></p>}
        {presentes.map((x) => (
          <div className={"pers" + (x.cupo === "invitado" || x.es_prueba ? " inv" : "")} key={x.id}>
            <span className="n">{cara(x.user_id, (x.user_id && nombre.get(x.user_id)) || x.persona_nombre || "—")}{x.cupo === "fija" && <Chincheta />}{(x.user_id && nombre.get(x.user_id)) || x.persona_nombre || "—"}</span>
            <details className="mn"><summary aria-label="Opciones">⋮</summary>
              <div>
                {perfil(x.user_id)}
                {c.estado === "programada" && empezada && x.user_id && <form action={a.noPresentado}>{oculto}<input type="hidden" name="id" value={x.id} /><Boton clase="">No se ha presentado</Boton></form>}
                {c.estado === "programada" && (
                  <form action={a.quitar}>{oculto}<input type="hidden" name="id" value={x.id} />
                    <p>Eliminar. ¿Devolver el crédito?</p>
                    <Boton clase="" name="devolver" value="si">Sí, devolver</Boton>
                    <Boton clase="" name="devolver" value="no">No, que cuente</Boton>
                  </form>
                )}
              </div>
            </details>
          </div>
        ))}

        {!!faltaron.length && <h2>No presentados/as</h2>}
        {faltaron.map((x) => (
          <div className="pers" key={x.id}>
            <span className="n">✕ {cara(x.user_id, (x.user_id && nombre.get(x.user_id)) || x.persona_nombre || "—")}{(x.user_id && nombre.get(x.user_id)) || x.persona_nombre || "—"}</span>
            <details className="mn"><summary aria-label="Opciones">⋮</summary><div>{perfil(x.user_id)}<form action={a.noPresentado}>{oculto}<input type="hidden" name="id" value={x.id} /><input type="hidden" name="vino" value="si" /><Boton clase="">Sí vino</Boton></form></div></details>
          </div>
        ))}

        {hueco && (
          <>
            <h2>Alumnos/as fijos/as</h2>
            <p><small>Vienen todas las semanas a esta hora, mientras les queden clases.</small></p>
            {(fijas ?? []).map((x) => (
              <div className="pers" key={x.id}>
                <span className="n">{cara(x.user_id, nombre.get(x.user_id) ?? "—")}<Chincheta />{nombre.get(x.user_id) ?? "—"}</span>
                <details className="mn"><summary aria-label="Opciones">⋮</summary><div>{perfil(x.user_id)}<form action={a.quitarFija}>{oculto}<input type="hidden" name="id" value={x.id} /><Boton clase="">Quitar plaza fija</Boton></form></div></details>
              </div>
            ))}
            <form action={a.ponerFijaClase} className="linea">{oculto}
              <select className="in" name="persona" aria-label="Persona fija"><option value="">Añadir persona…</option>{clientes.filter((x) => x.rol === "alumno" && !(fijas ?? []).some((y) => y.user_id === x.id)).map((x) => <option key={x.id} value={x.id}>{x.nombreCompleto}</option>)}</select>
              <Boton clase="b s">Hacer fijo/a</Boton>
            </form>
          </>
        )}

        <h2>Cancelados sin crédito devuelto</h2>
        {!sin.length && <p><small>Nadie</small></p>}
        {sin.map((x) => (
          <div className="pers" key={x.id} style={{ flexWrap: "wrap" }}>
            <span className="n">{cara(x.user_id, (x.user_id && nombre.get(x.user_id)) || x.persona_nombre || "Cliente borrado/a")}{(x.user_id && nombre.get(x.user_id)) || x.persona_nombre || "Cliente borrado/a"}</span>
            <span className="acc3">
              {x.user_id && <Link className="b x" href={`/admin/clientes/${x.user_id}`}>Ver perfil</Link>}
              {x.estado === "cancelada_tarde" && <form action={a.devolverCredito}>{oculto}<input type="hidden" name="id" value={x.id} /><Boton clase="b x">Devolver crédito</Boton></form>}
              {c.estado === "programada" && x.user_id && <form action={a.apuntar}>{oculto}<input type="hidden" name="persona" value={x.user_id} /><Boton clase="b" confirma={aviso}>Apuntar a la clase</Boton></form>}
            </span>
          </div>
        ))}

        <h2>Anulados (crédito devuelto)</h2>
        {!con.length && <p><small>Nadie</small></p>}
        {con.map((x) => (
          <div className="pers" key={x.id}>
            <span className="n">{cara(x.user_id, (x.user_id && nombre.get(x.user_id)) || x.persona_nombre || "Cliente borrado/a")}{(x.user_id && nombre.get(x.user_id)) || x.persona_nombre || "Cliente borrado/a"}</span>
            <details className="mn"><summary aria-label="Opciones">⋮</summary><div>{perfil(x.user_id)}{x.estado === "cancelada" && <form action={a.contarCredito}>{oculto}<input type="hidden" name="id" value={x.id} /><Boton clase="" confirma="¿Que cuente el crédito? Se le quitará del bono.">Contar crédito</Boton></form>}</div></details>
          </div>
        ))}

        <h2>Lista de espera</h2>
        {!espera?.length && <p><small>Nadie esperando</small></p>}
        {(espera ?? []).map((x, i) => (
          <div className="pers" key={x.id}>
            <span className="n">{i + 1}. {cara(x.user_id, nombre.get(x.user_id) ?? "—")}{nombre.get(x.user_id) ?? "—"}</span>
            <details className="mn"><summary aria-label="Opciones">⋮</summary>
              <div>{perfil(x.user_id)}<form action={a.quitarEspera}>{oculto}<input type="hidden" name="id" value={x.id} /><Boton clase="">Eliminar</Boton></form></div>
            </details>
          </div>
        ))}

        {c.estado === "programada" && (
          <details className="tarj" style={{ marginTop: 18 }}><summary style={{ color: "var(--mal)", margin: 0 }}>Cancelar clase</summary>
            <form action={a.cancelarClase}>{oculto}
              <p><small>A cada persona apuntada se le devuelve 1 crédito. La lista de espera no cuenta.</small></p>
              <label className="c">¿Cuántos días alargas sus bonos?<input type="number" name="dias" min={0} max={60} defaultValue={0} /></label>
              <label className="c">Motivo<select name="motivo_tipo" defaultValue="Otro">{[...MOTIVOS, ...propios].map((m) => <option key={m}>{m}</option>)}</select></label>
              <label className="c">O escribe un motivo nuevo (opcional)<input name="motivo_nuevo" maxLength={60} /></label>
              <label className="check"><input type="checkbox" name="guardar_motivo" />Guardar este motivo para otras veces</label>
              <label className="c">Detalle (opcional)<input name="motivo" maxLength={150} /></label>
              <Boton clase="b rojo ancho" confirma="¿Cancelar la clase?">Cancelar la clase</Boton>
            </form>
          </details>
        )}
      </>
    );
  }

  // Calendario: semana o mes
  const mes = vista === "mes";
  const [y, m] = dia.split("-").map(Number);
  const primero = `${y}-${String(m).padStart(2, "0")}-01`;
  const finMes = mas(m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`, -1);
  const l = lunes(dia);
  const desde = mes ? lunes(primero) : l;
  const hasta = mes ? mas(lunes(finMes), 7) : mas(l, 7);
  const { data: delRango } = await db.from("sesiones_clase").select("id, tipo_id, empieza_en, plazas, estado, duracion_min, reservas(estado, asistencia)")
    .gte("empieza_en", instanteMadrid(desde, "00:00")!.toISOString()).lt("empieza_en", instanteMadrid(hasta, "00:00")!.toISOString()).order("empieza_en");
  const sesiones = (delRango ?? []).filter((s) => clave(s.empieza_en) === dia);
  const hay = new Set((delRango ?? []).map((s) => clave(s.empieza_en)));
  const href = (d: string, v = vista) => `${base}&d=${d}&vista=${v}`;
  const salto = mes ? [m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, "0")}-01`, m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`] : [mas(dia, -7), mas(dia, 7)];
  const dias = Array.from({ length: mes ? Math.round((Date.parse(hasta) - Date.parse(desde)) / 864e5) : 7 }, (_, i) => mas(desde, i));
  return (
    <>
      <div className="selector" style={{ marginLeft: "auto", display: "flex", width: "fit-content" }}><Link href={href(dia, "semana")} aria-current={!mes ? "true" : undefined}>Semana</Link><Link href={href(dia, "mes")} aria-current={mes ? "true" : undefined}>Mes</Link></div>
      <div className="cabmes">
        {mes ? <Link href={href(salto[0])} aria-label="Mes anterior">‹</Link> : <span />}
        <h2>{MESES[m - 1][0].toUpperCase() + MESES[m - 1].slice(1)} {y}</h2>
        {mes ? <Link href={href(salto[1])} aria-label="Mes siguiente">›</Link> : <span />}
      </div>
      {mes ? (
        <>
          <div className="mesg">
            {L7.map((x) => <div className="le" key={x}>{x}</div>)}
            {dias.map((d) => <Link key={d} href={href(d)} className={"dd" + (d.slice(0, 7) !== primero.slice(0, 7) ? " fuera" : "") + (hay.has(d) ? " hay" : "")} aria-current={d === dia ? "date" : undefined}>{Number(d.slice(8))}<i style={hay.has(d) ? undefined : { display: "none" }} /></Link>)}
          </div>
        </>
      ) : (
        <div className="sem7">
          <Link className="fl" href={href(salto[0])} aria-label="Semana anterior">‹</Link>
          {dias.map((d, i) => <Link key={d} href={href(d)} className={"dd" + (d === hoy() ? " hoy" : "")} aria-current={d === dia ? "date" : undefined}>{L7[i]}<b>{Number(d.slice(8))}</b></Link>)}
          <Link className="fl" href={href(salto[1])} aria-label="Semana siguiente">›</Link>
        </div>
      )}
      <p><small>{DIAS[(new Date(dia + "T12:00:00Z").getUTCDay() + 6) % 7]} {Number(dia.slice(8))}</small></p>
      {!sesiones.length && <p className="centro"><small>No hay clases este día</small></p>}
      {sesiones.map((s) => {
        const t = tipoDe(s.tipo_id);
        const n = (s.reservas as { estado: string; asistencia: string | null }[]).filter((x) => x.estado === "reservada" && x.asistencia !== "no_asistio").length;
        const cancel = s.estado === "cancelada";
        return (
          <Link key={s.id} className={"clase" + (cancel ? " cancelada" : "") + (t?.color ? " tc" : "")} style={t?.color ? ({ "--tc": t.color } as React.CSSProperties) : undefined} href={`${base}&d=${dia}&vista=${vista}&c=${s.id}`}>
            <b>{cancel ? "✕ " : ""}{t?.nombre ?? "Clase"}{cancel && <span className="pill mal" style={{ marginLeft: 8 }}>Cancelada</span>}</b>
            <div className="hr"><Reloj />{hora(s.empieza_en)} – {finDe(s.empieza_en, Number(s.duracion_min ?? t?.duracion_min ?? 60))}</div>
            <Ocupacion n={n} plazas={s.plazas} />
          </Link>
        );
      })}
    </>
  );
}

import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { listaClientes } from "@/lib/clientes";
import { fotosDe } from "@/lib/fotos";
import Avatar from "../../Avatar";
import { instanteMadrid } from "@/lib/fechas";
import { clave, hora, hoy, lunes, mas } from "@/lib/dia";
import { Atras, Campo } from "../../ui";
import { Boton } from "../../Cliente";
import * as a from "./acciones";
import { DIAS } from "./dias";
import type { Tipo } from "./tipo";
import AjustesClase from "./AjustesClase";
import { deTipo } from "@/lib/config-reservas";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const L7 = ["L", "M", "X", "J", "V", "S", "D"];
type P = { modo: string; tipos: Tipo[]; semana: string; vista: string; plantilla: string; editar: string; editarHora: string; nueva: string; nuevaH: string; pub: { p: string; d: string; h: string; n: string } | null };

export default async function Horarios({ modo, tipos, semana, vista, plantilla, editar, editarHora, nueva, nuevaH, pub }: P) {
  const db = createAdminClient();
  const { data: plantillas } = await db.from("plantillas_horario").select("*").order("orden").order("nombre");
  const { data: pubs } = await db.from("publicaciones_horario").select("plantilla_id").lte("desde", hoy()).gte("hasta", hoy()).order("creado_en", { ascending: false });
  const actualId = pubs?.[0]?.plantilla_id as string | undefined;
  const actual = plantillas?.find((x) => x.id === actualId);
  const pl = modo === "plantillas" ? (plantillas?.find((x) => x.id === plantilla) ?? actual ?? plantillas?.[0]) : undefined;
  const V = modo === "plantillas" ? "plantillas" : "horarios";
  const l = lunes(semana);
  const mes = vista === "mes" && !pl;
  const base = `v=${V}${pl ? `&p=${pl.id}` : ""}`;
  const r = `${base}${pl ? "" : `&s=${semana}`}${vista === "mes" ? "&h=mes" : ""}`;
  const durDe = (id: string) => Number((tipos.find((t) => t.id === id) as { duracion_min?: number } | undefined)?.duracion_min) || 60;
  const nombreTipo = (id: string) => tipos.find((t) => t.id === id)?.nombre ?? "Clase";
  const colorTipo = (id: string) => (tipos.find((t) => t.id === id) as { color?: string | null } | undefined)?.color;

  const barra = (
    <>
      <div className="sel2">
        {pl && <details className="mn" style={{ flex: 1 }}>
          <summary style={{ border: "1px solid var(--ln)", borderRadius: 10, padding: "8px 12px", color: "var(--tx)", fontSize: 14 }}>{pl?.nombre} ▾</summary>
          <div style={{ left: 0, right: "auto" }}>
            {plantillas?.map((x) => <Link key={x.id} href={`/admin/reservas?v=plantillas&p=${x.id}`}>{x.nombre} {x.id === actualId && <span className="pill az">★ Actual</span>}</Link>)}
          </div>
        </details>}
        {pl && <details className="capsula"><summary>+ Crear nueva plantilla</summary>
          <form action={a.nuevaPlantilla} className="tarj" style={{ marginTop: 8 }}><input type="hidden" name="r" value={r} /><Campo n="nombre" t="Nombre" req />
            <label className="c">Copiar de<select name="copiar"><option value="">Empezar vacía</option>{plantillas?.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></label><Boton clase="b ancho">Crear</Boton></form>
        </details>}
        {!pl && <div className="selector" style={{ margin: 0 }}><Link href={`/admin/reservas?v=horarios&s=${semana}`} aria-current={!mes ? "true" : undefined}>Semana</Link><Link href={`/admin/reservas?v=horarios&s=${semana}&h=mes`} aria-current={mes ? "true" : undefined}>Mes</Link></div>}
      </div>
      <div className="sel2">
        {!pl && <details className="mas2"><summary>Publicar horario</summary>
          <form action={a.publicar} className="tarj" style={{ marginTop: 8 }}>
            <input type="hidden" name="r" value={r} />
            <label className="c">Plantilla<select name="plantilla" defaultValue={actual?.id}>{plantillas?.map((x) => <option key={x.id} value={x.id}>{x.nombre}{x.id === actualId ? " ★" : ""}</option>)}</select></label>
            <div className="dos"><Campo n="desde" t="Desde" type="date" v={l < hoy() ? hoy() : l} req /><Campo n="hasta" t="Hasta" type="date" v={mas(l < hoy() ? hoy() : l, 27)} req /></div>
            <Boton clase="b ancho">Publicar</Boton>
          </form></details>}
        <Link className="b" href={pl ? `/admin/reservas?v=plantillas&p=${pl.id}&nh=1` : `/admin/reservas?v=horarios&s=${semana}&n=1`}>+ Añadir clase</Link>
        {pl && <form action={a.borrarPlantilla}><input type="hidden" name="r" value={r} /><input type="hidden" name="plantilla" value={pl.id} /><Boton clase="b x" confirma="¿Borrar esta plantilla?">Borrar</Boton></form>}
        {pl && pl.id === actualId && <span className="pill az">★ Actual</span>}
      </div>
    </>
  );

  // Aviso al publicar sobre clases ya publicadas
  if (pub) {
    return (
      <>
        {barra}
        <div className="tarj">
          <b>Ya hay {pub.n} {pub.n === "1" ? "clase publicada" : "clases publicadas"} en esas fechas</b>
          <p><small>¿Quieres publicar el horario de todos modos? Las clases que ya existen no se tocan.</small></p>
          <form action={a.publicar} className="acc3"><input type="hidden" name="r" value={r} /><input type="hidden" name="plantilla" value={pub.p} /><input type="hidden" name="desde" value={pub.d} /><input type="hidden" name="hasta" value={pub.h} /><input type="hidden" name="seguro" value="si" />
            <Boton clase="b">Sí, publicar</Boton><Link className="b x" href="/admin/reservas?v=horarios">No</Link></form>
        </div>
      </>
    );
  }

  // Añadir clase suelta
  if (nueva) {
    const g = deTipo(tipos[0]);
    return (
      <>
        <Atras href={`/admin/reservas?v=horarios&s=${semana}`} />
        <h1>Añadir clase</h1>
        <form action={a.crearClase}><input type="hidden" name="r" value={r} />
          <label className="c">Tipo de clase<select name="tipo">{tipos.filter((t) => t.activo).map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}</select></label>
          <div className="dos"><Campo n="dia" t="Fecha" type="date" v={hoy()} req /><Campo n="hora" t="Hora" type="time" req /></div>
          <AjustesClase extra={{ duracion: null, gduracion: durDe(tipos[0]?.id), online: false, enlace: "" }} v={null} g={g} gubi={typeof tipos[0]?.ubicacion === "string" ? (tipos[0].ubicacion as string) : ""} />
          <Boton clase="b ancho">Crear clase</Boton>
        </form>
      </>
    );
  }

  // Editar una clase publicada
  if (editar) {
    const { data: c } = await db.from("sesiones_clase").select("*").eq("id", editar).maybeSingle();
    if (c) {
      const d = clave(c.empieza_en);
      const { count: apuntados } = await db.from("reservas").select("id", { count: "exact", head: true }).eq("sesion_id", c.id).eq("estado", "reservada").or("asistencia.is.null,asistencia.neq.no_asistio");
      return (
        <>
          <Atras href={`/admin/reservas?v=horarios&s=${d}`} />
          <h1>Editar clase</h1>
          <form action={a.configurarClase}>
            <input type="hidden" name="r" value={`v=horarios&s=${d}`} /><input type="hidden" name="sesion" value={c.id} /><input type="hidden" name="dia" value={d} />
            <label className="c">Tipo de clase<select name="tipo" defaultValue={c.tipo_id}>{tipos.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}</select></label>
            <div className="dos"><Campo n="hora" t="Hora" type="time" v={hora(c.empieza_en)} req /><label className="c">Fecha<input value={d} disabled readOnly /></label></div>
            <AjustesClase extra={{ duracion: c.duracion_min, gduracion: durDe(c.tipo_id), online: !!c.online, enlace: ((await db.from("clase_enlaces").select("enlace").eq("sesion_id", c.id).maybeSingle()).data?.enlace as string) ?? "" }} v={c as never} g={deTipo(tipos.find((t) => t.id === c.tipo_id))} ubi={c.ubicacion} coach={(c as { coach_id?: string | null }).coach_id ?? null} gubi={String(tipos.find((t) => t.id === c.tipo_id)?.ubicacion ?? "")} />
            <Boton clase="b ancho">Guardar</Boton>
          </form>
          <p><Link className="atras" href={`/admin/reservas?v=reservas&d=${d}&c=${c.id}`}>Ver participantes ›</Link></p>
          <form action={a.borrarClase}><input type="hidden" name="r" value={`v=horarios&s=${d}`} /><input type="hidden" name="sesion" value={c.id} /><Boton clase="atras" confirma={apuntados ? `Esta clase tiene ${apuntados} ${apuntados === 1 ? "persona apuntada" : "personas apuntadas"}. ¿Quieres eliminarla de todas formas y devolverles el crédito?` : "¿Quitar esta clase del horario?"}>Quitar esta clase</Boton></form>
        </>
      );
    }
  }

  const clientes = pl ? await listaClientes() : [];
  const nombre = new Map(clientes.map((c) => [c.id, c.nombreCompleto]));

  if (pl && nuevaH) {
    return (
      <>
        <Atras href={`/admin/reservas?v=plantillas&p=${pl.id}`} />
        <h1>Crear clase</h1>
        <form action={a.anadirHora}><input type="hidden" name="r" value={`v=plantillas&p=${pl.id}`} /><input type="hidden" name="plantilla" value={pl.id} />
          <label className="c">¿Qué tipo de entrenamiento es?<select name="tipo">{tipos.filter((t) => t.activo).map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}</select></label>
          <div className="c">Días de la semana (puedes elegir varios)
            <div className="acc3" style={{ marginTop: 6 }}>{DIAS.map((d, i) => <label key={d} className="check" style={{ margin: 0 }}><input type="checkbox" name="dia_semana" value={i + 1} />{d.slice(0, 3)}</label>)}</div>
          </div>
          <Campo n="hora" t="Hora" type="time" req />
          <label className="c">Alumnos/as fijos/as (opcional)<select name="fijos" multiple size={6}>{clientes.filter((c) => c.rol === "alumno").map((c) => <option key={c.id} value={c.id}>{c.nombreCompleto}</option>)}</select></label>
          <AjustesClase extra={{ duracion: null, gduracion: durDe(tipos[0]?.id), online: false, enlace: "" }} v={null} g={deTipo(tipos[0])} gubi={String(tipos[0]?.ubicacion ?? "")} />
          <Boton clase="b ancho">Crear clase</Boton>
        </form>
      </>
    );
  }

  // Rejilla
  type Cel = { id: string; color?: string | null; txt: string; href: string; cancel?: boolean; col: number; h: number; m: number; dur: number };
  let celdas: Cel[] = [];
  let cab: { t: string; hoy?: boolean }[] = [];
  let sesionesMes: Set<string> | null = null;
  if (pl) {
    const { data: filas } = await db.from("plantilla_clases").select("*").eq("plantilla_id", pl.id);
    celdas = (filas ?? []).map((f) => ({ id: f.id, txt: nombreTipo(f.tipo_id), color: colorTipo(f.tipo_id), href: `/admin/reservas?v=plantillas&p=${pl.id}&eh=${f.id}`, col: f.dia_semana - 1, h: Number(String(f.hora).slice(0, 2)), m: Number(String(f.hora).slice(3, 5)) || 0, dur: Number(f.duracion_min) || durDe(f.tipo_id) }));
    cab = DIAS.map((x) => ({ t: x.slice(0, 3) }));
  } else if (mes) {
    const [y, m] = semana.split("-").map(Number);
    const primero = `${y}-${String(m).padStart(2, "0")}-01`;
    const fin = mas(m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`, -1);
    const { data } = await db.from("sesiones_clase").select("empieza_en").gte("empieza_en", instanteMadrid(lunes(primero), "00:00")!.toISOString()).lt("empieza_en", instanteMadrid(mas(lunes(fin), 7), "00:00")!.toISOString());
    sesionesMes = new Set((data ?? []).map((s) => clave(s.empieza_en)));
    const dias = Array.from({ length: Math.round((Date.parse(mas(lunes(fin), 7)) - Date.parse(lunes(primero))) / 864e5) }, (_, i) => mas(lunes(primero), i));
    const sig = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
    const ant = m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, "0")}-01`;
    return (
      <>
        {barra}
        <div className="cabmes"><h2>{MESES[m - 1][0].toUpperCase() + MESES[m - 1].slice(1)} {y}</h2><span><Link href={`/admin/reservas?v=horarios&h=mes&s=${ant}`}>‹</Link>{" "}<Link href={`/admin/reservas?v=horarios&h=mes&s=${sig}`}>›</Link></span></div>
        <div className="mesg">
          {L7.map((x) => <div className="le" key={x}>{x}</div>)}
          {dias.map((d) => <Link key={d} href={`/admin/reservas?v=horarios&s=${d}`} className={"dd" + (d.slice(0, 7) !== primero.slice(0, 7) ? " fuera" : "")} aria-current={d === hoy() ? "date" : undefined}>{Number(d.slice(8))}<i style={sesionesMes!.has(d) ? undefined : { display: "none" }} /></Link>)}
        </div>
      </>
    );
  } else {
    const { data } = await db.from("sesiones_clase").select("id, tipo_id, empieza_en, estado, duracion_min").gte("empieza_en", instanteMadrid(l, "00:00")!.toISOString()).lt("empieza_en", instanteMadrid(mas(l, 7), "00:00")!.toISOString()).order("empieza_en");
    celdas = (data ?? []).map((s) => ({ id: s.id, txt: `${hora(s.empieza_en)} ${nombreTipo(s.tipo_id)}`, color: colorTipo(s.tipo_id), href: `/admin/reservas?v=horarios&e=${s.id}`, cancel: s.estado === "cancelada", col: (new Date(clave(s.empieza_en) + "T12:00:00Z").getUTCDay() + 6) % 7, h: Number(hora(s.empieza_en).slice(0, 2)), m: Number(hora(s.empieza_en).slice(3, 5)) || 0, dur: Number(s.duracion_min) || durDe(s.tipo_id) }));
    cab = DIAS.map((x, i) => ({ t: `${x.slice(0, 3)} ${Number(mas(l, i).slice(8))}`, hoy: mas(l, i) === hoy() }));
  }
  // Las clases que coinciden en el mismo rato van una al lado de la otra, no encima.
  const sitio = new Map<string, { n: number; de: number }>();
  for (let col = 0; col < 7; col++) {
    const delDia = celdas.filter((c) => c.col === col).map((c) => ({ id: c.id, ini: c.h * 60 + c.m, fin: c.h * 60 + c.m + Math.max(20, c.dur) })).sort((x, y) => x.ini - y.ini);
    let grupo: { id: string; n: number }[] = [], carriles: number[] = [], finGrupo = 0;
    const cerrar = () => { for (const g of grupo) sitio.set(g.id, { n: g.n, de: carriles.length }); grupo = []; carriles = []; };
    for (const c of delDia) {
      if (c.ini >= finGrupo) cerrar();
      let n = carriles.findIndex((fin) => fin <= c.ini);
      if (n < 0) n = carriles.length;
      carriles[n] = c.fin;
      finGrupo = Math.max(finGrupo, c.fin);
      grupo.push({ id: c.id, n });
    }
    cerrar();
  }
  const ancho = (id: string): React.CSSProperties => {
    const s = sitio.get(id);
    return s && s.de > 1 ? { left: `calc(${(100 * s.n) / s.de}% + 2px)`, right: `calc(${100 - (100 * (s.n + 1)) / s.de}% + 2px)`, padding: "4px 2px" } : {};
  };
  const horas = celdas.map((c) => c.h);
  const h0 = horas.length ? Math.min(...horas) : 9;
  const h1 = horas.length ? Math.max(...horas) : 21;
  const filasH = Array.from({ length: h1 - h0 + 1 }, (_, i) => h0 + i);

  // Detalle de una clase de la plantilla
  if (pl && editarHora) {
    const { data: h } = await db.from("plantilla_clases").select("*").eq("id", editarHora).maybeSingle();
    if (h) {
      const { data: fijas } = await db.from("plantilla_fijas").select("id, user_id").match({ plantilla_id: pl.id, tipo_id: h.tipo_id, dia_semana: h.dia_semana, hora: h.hora });
      const rr = `v=plantillas&p=${pl.id}&eh=${h.id}`;
      const fotos = await fotosDe((fijas ?? []).map((x) => x.user_id));
      return (
        <>
          <Atras href={`/admin/reservas?v=plantillas&p=${pl.id}`} />
          <h1>Editar clase</h1>
          <form action={a.editarHora}><input type="hidden" name="r" value={rr} /><input type="hidden" name="id" value={h.id} />
            <label className="c">Tipo de clase<select name="tipo" defaultValue={h.tipo_id}>{tipos.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}</select></label>
            <div className="dos"><label className="c">Día<select name="dia_semana" defaultValue={h.dia_semana}>{DIAS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select></label><Campo n="hora" t="Hora" type="time" v={String(h.hora).slice(0, 5)} req /></div>
            <AjustesClase extra={{ duracion: h.duracion_min, gduracion: durDe(h.tipo_id), online: !!h.online, enlace: ((await db.from("plantilla_enlaces").select("enlace").eq("plantilla_clase_id", h.id).maybeSingle()).data?.enlace as string) ?? "" }} v={h as never} g={deTipo(tipos.find((t) => t.id === h.tipo_id))} ubi={h.ubicacion} coach={(h as { coach_id?: string | null }).coach_id ?? null} gubi={String(tipos.find((t) => t.id === h.tipo_id)?.ubicacion ?? "")} />
            <Boton clase="b ancho">Guardar cambios</Boton>
          </form>
          <h2>Alumnos/as fijos/as</h2>
          {!fijas?.length && <p><small>Nadie todavía</small></p>}
          {(fijas ?? []).map((x) => (
            <div className="pers" key={x.id}><span className="n"><Avatar nombre={nombre.get(x.user_id) ?? "—"} url={fotos.get(x.user_id)} />{nombre.get(x.user_id)}</span>
              <details className="mn"><summary aria-label="Opciones">⋮</summary><div><Link href={`/admin/clientes/${x.user_id}`}>Ver perfil</Link><form action={a.quitarFija}><input type="hidden" name="r" value={rr} /><input type="hidden" name="id" value={x.id} /><Boton clase="">Eliminar</Boton></form></div></details>
            </div>
          ))}
          <form action={a.ponerFija} className="linea"><input type="hidden" name="r" value={rr} /><input type="hidden" name="id" value={h.id} /><select className="in" name="persona" aria-label="Persona fija"><option value="">Añadir persona…</option>{clientes.filter((c) => c.rol === "alumno" && !fijas?.some((f) => f.user_id === c.id)).map((c) => <option key={c.id} value={c.id}>{c.nombreCompleto}</option>)}</select><Boton clase="b">Añadir</Boton></form>
          <form action={a.quitarHora}><input type="hidden" name="r" value={`v=plantillas&p=${pl.id}`} /><input type="hidden" name="id" value={h.id} /><Boton clase="atras" confirma="¿Quitar esta clase de la plantilla?">Quitar de la plantilla</Boton></form>
        </>
      );
    }
  }

  return (
    <>
      {barra}
      {!pl && (
        <div className="flechas" style={{ marginBottom: 8 }}>
          <Link href={`/admin/reservas?v=horarios&s=${mas(l, -7)}`} aria-label="Semana anterior">‹</Link>
          <b>{Number(l.slice(8))} {MESES[Number(l.slice(5, 7)) - 1]} – {Number(mas(l, 6).slice(8))} {MESES[Number(mas(l, 6).slice(5, 7)) - 1]}</b>
          <Link href={`/admin/reservas?v=horarios&s=${mas(l, 7)}`} aria-label="Semana siguiente">›</Link>
        </div>
      )}
      {!celdas.length && <p className="centro"><small>{pl ? "Esta plantilla no tiene clases todavía" : "Esta semana no hay nada publicado"}</small></p>}
      <div className="rejilla">
        <div className="cb" />
        {cab.map((c) => <div className={"cb" + (c.hoy ? " hoy" : "")} key={c.t}>{c.t}</div>)}
        {filasH.map((h) => (
          <div key={h} style={{ display: "contents" }}>
            <div className="hh">{String(h).padStart(2, "0")}:00</div>
            {DIAS.map((_, col) => <div key={col}>{celdas.filter((c) => c.col === col && c.h === h).map((c) => <Link key={c.id} href={c.href} className={c.cancel ? "cancelada" : c.color ? "tc" : undefined} style={{ top: c.m + 3, height: Math.max(20, c.dur - 6), ...ancho(c.id), ...(c.color ? ({ "--tc": c.color } as React.CSSProperties) : {}) }}>{c.txt}</Link>)}</div>)}
          </div>
        ))}
      </div>
    </>
  );
}

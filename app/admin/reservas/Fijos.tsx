import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { listaClientes } from "@/lib/clientes";
import { fotosDe } from "@/lib/fotos";
import { clave, hora, hoy } from "@/lib/dia";
import Avatar from "../../Avatar";
import { Boton } from "../../Cliente";
import * as a from "./acciones";
import { DIAS } from "./dias";
import type { Tipo } from "./tipo";

const corta = (d: string) => new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(d.slice(0, 10) + "T12:00:00Z"));
const semana = (d: string) => new Date(d + "T12:00:00Z").getUTCDay() || 7;

// Quién tiene plaza fija en una plantilla, en qué horas, cómo va su tarifa y dónde no se le ha podido apuntar.
export default async function Fijos({ tipos, plantilla }: { tipos: Tipo[]; plantilla: string }) {
  const db = createAdminClient();
  const [{ data: plantillas }, { data: pubs }] = await Promise.all([
    db.from("plantillas_horario").select("id, nombre").order("orden").order("nombre"),
    db.from("publicaciones_horario").select("plantilla_id, desde, hasta").gte("hasta", hoy()).order("creado_en", { ascending: false }),
  ]);
  const actualId = pubs?.find((p) => p.desde <= hoy())?.plantilla_id as string | undefined;
  const pl = plantillas?.find((x) => x.id === plantilla) ?? plantillas?.find((x) => x.id === actualId) ?? plantillas?.[0];
  if (!pl) return <p className="centro"><small>Crea primero una plantilla de horario.</small></p>;

  const [{ data: horas }, { data: filas }, clientes] = await Promise.all([
    db.from("plantilla_clases").select("id, tipo_id, dia_semana, hora, plazas").eq("plantilla_id", pl.id).order("dia_semana").order("hora"),
    db.from("plantilla_fijas").select("id, user_id, tipo_id, dia_semana, hora").eq("plantilla_id", pl.id).order("dia_semana").order("hora"),
    listaClientes(),
  ]);
  const { data: plazo } = await db.from("ajustes").select("valor").eq("clave", "recuperacion_dias").maybeSingle();
  const general = Number(plazo?.valor ?? 30);
  // Plazos propios. Antes del paso 171 en la base de datos la columna no existe y solo se ofrece el general.
  const propios = await db.from("profiles").select("id, recuperacion_dias").in("id", (filas ?? []).map((f) => f.user_id as string));
  const propioDe = new Map((propios.data ?? []).map((x) => [x.id as string, x.recuperacion_dias as number | null]));
  const claveHora = (x: { tipo_id: string; dia_semana: number; hora: string }) => `${x.tipo_id}|${x.dia_semana}|${x.hora.slice(0, 5)}`;
  const textoHora = (x: { tipo_id: string; dia_semana: number; hora: string }) => `${DIAS[x.dia_semana - 1]} ${x.hora.slice(0, 5)} · ${tipos.find((t) => t.id === x.tipo_id)?.nombre ?? "Clase"}`;
  const nombre = new Map(clientes.map((c) => [c.id, c.nombreCompleto]));
  const personas = [...new Set((filas ?? []).map((f) => f.user_id as string))].sort((x, y) => (nombre.get(x) ?? "").localeCompare(nombre.get(y) ?? "", "es"));

  const [{ data: bonos }, { data: clases }, fotos] = await Promise.all([
    db.from("bonos").select("user_id, servicio, estado, clases_restantes, caduca_en").in("user_id", personas).neq("servicio", "online").in("estado", ["activo", "en_cola", "agotado"]),
    db.from("sesiones_clase").select("id, tipo_id, empieza_en, plazas").eq("estado", "programada").gt("empieza_en", new Date().toISOString()).order("empieza_en").limit(500),
    fotosDe(personas),
  ]);

  // Las clases ya creadas con esta plantilla.
  const suyas = (clases ?? []).filter((c) => {
    const dia = clave(c.empieza_en);
    return pubs?.find((p) => p.desde <= dia && p.hasta >= dia)?.plantilla_id === pl.id;
  });
  const { data: reservas } = suyas.length ? await db.from("reservas").select("sesion_id, user_id, estado").in("sesion_id", suyas.map((c) => c.id)) : { data: [] };
  // Lo que ya tienen reservado (fijo o no) en las clases que faltan.
  const { data: porVenir } = clases?.length ? await db.from("reservas").select("user_id").eq("estado", "reservada").in("user_id", personas).in("sesion_id", clases.map((c) => c.id)) : { data: [] };
  const faltan = (persona: string) => {
    const mias = new Set((filas ?? []).filter((f) => f.user_id === persona).map(claveHora));
    return suyas
      .filter((c) => mias.has(claveHora({ tipo_id: c.tipo_id, dia_semana: semana(clave(c.empieza_en)), hora: hora(c.empieza_en) })))
      .filter((c) => !reservas?.some((r) => r.sesion_id === c.id && r.user_id === persona))
      .map((c) => ({ dia: clave(c.empieza_en), llena: (reservas?.filter((r) => r.sesion_id === c.id && r.estado === "reservada").length ?? 0) >= c.plazas }));
  };

  const r = `v=fijos&p=${pl.id}`;
  const oculto = <input type="hidden" name="r" value={r} />;
  const opciones = (horas ?? []).map((h) => <option key={h.id} value={h.id}>{textoHora(h)}</option>);

  return (
    <>
      <p style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {plantillas!.map((x) => <Link key={x.id} className={x.id === pl.id ? "b s" : "b x"} href={`/admin/reservas?v=fijos&p=${x.id}`}>{x.nombre}{x.id === actualId ? " ★" : ""}</Link>)}
      </p>

      <form action={a.ponerFija} className="linea">{oculto}
        <select className="in" name="persona" aria-label="Persona" required><option value="">Persona…</option>{clientes.filter((c) => c.rol === "alumno").map((c) => <option key={c.id} value={c.id}>{c.nombreCompleto}</option>)}</select>
        <select className="in" name="id" aria-label="Día y hora" required><option value="">Día y hora…</option>{opciones}</select>
        <Boton clase="b">Hacer fijo/a</Boton>
      </form>

      <form className="tarj fila-guardar" action={a.guardarRecuperacion}>
        <label className="c">Días para recuperar una clase cancelada a tiempo (general)<input type="number" name="dias" min={0} max={365} defaultValue={general} required /></label>
        <small>Con 0 no se recupera: la clase vuelve a su tarifa.</small>
        <Boton clase="b">Guardar</Boton>
      </form>

      <h2>Clientes fijos ({personas.length})</h2>
      {!personas.length && <p><small>Nadie tiene plaza fija en esta plantilla todavía.</small></p>}
      {personas.map((p) => {
        const suBono = (bonos ?? []).filter((b) => b.user_id === p && (!b.caduca_en || Date.parse(b.caduca_en) > Date.now()));
        const libres = suBono.reduce((n, b) => n + b.clases_restantes, 0);
        const reservadas = porVenir?.filter((x) => x.user_id === p).length ?? 0;
        const sin = faltan(p);
        const llenas = sin.filter((x) => x.llena);
        const otras = sin.filter((x) => !x.llena);
        const fin = suBono.map((b) => (b.caduca_en as string | null) ?? "").sort().at(-1);
        return (
          <div className="tarj" key={p}>
            <Link href={`/admin/clientes/${p}`} style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 600 }}><Avatar nombre={nombre.get(p) ?? "—"} url={fotos.get(p)} />{nombre.get(p) ?? "—"}</Link>
            <p><small>{libres || reservadas
              ? `${reservadas} ${reservadas === 1 ? "clase reservada" : "clases reservadas"} · ${libres} por reservar${fin ? ` · tarifa hasta el ${corta(clave(fin))}` : ""}`
              : <b>Sin clases disponibles: no se le apuntará hasta que renueve.</b>}</small></p>
            {!!llenas.length && <p><small>⚠️ No ha cabido (clase llena): {llenas.map((x) => corta(x.dia)).join(", ")}</small></p>}
            {!!otras.length && libres > 0 && <p><small>⚠️ Sin apuntar: {otras.map((x) => corta(x.dia)).join(", ")} (no le llegan las clases, la tarifa o tiene un pago pendiente)</small></p>}
            {!propios.error && (
              <form className="linea" action={a.guardarRecuperacionDe}><input type="hidden" name="persona" value={p} />
                <small>Días para recuperar</small>
                <input className="in" type="number" name="dias" min={0} max={365} style={{ width: 90, flex: "none" }} defaultValue={propioDe.get(p) ?? ""} placeholder={String(general)} aria-label={`Días para recuperar de ${nombre.get(p) ?? ""}`} />
                <Boton clase="b x">Guardar</Boton>
              </form>
            )}
            {(filas ?? []).filter((f) => f.user_id === p).map((f) => (
              <div className="pers" key={f.id}>
                <span className="n">{textoHora(f)}</span>
                <details className="mn"><summary aria-label="Opciones">⋮</summary><div>
                  <form action={a.cambiarFija}>{oculto}<input type="hidden" name="id" value={f.id} />
                    <select className="in" name="hora" aria-label="Nueva hora" required><option value="">Cambiar a…</option>{opciones}</select>
                    <Boton clase="">Cambiar de hora</Boton>
                  </form>
                  <form action={a.quitarFija}>{oculto}<input type="hidden" name="id" value={f.id} /><Boton clase="" confirma="¿Quitar esta plaza fija? Se liberan sus clases que aún no han pasado.">Quitar plaza fija</Boton></form>
                </div></details>
              </div>
            ))}
          </div>
        );
      })}
    </>
  );
}

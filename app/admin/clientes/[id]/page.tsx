import Aro from "./Aro";
import Correo from "./Correo";
import Fechas from "../../pagos/Fechas";
import { cadaTexto } from "@/lib/periodos";
import { firmadosPor } from "@/lib/firmas";
import { usoImagen } from "@/lib/imagen";
import { porVenir } from "@/lib/porVenir";
import { fotosDe } from "@/lib/fotos";
import Avatar from "../../../Avatar";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirCliente, admin } from "@/lib/yo";
import { clave, diaLargo, euro, fecha, hora, hoy } from "@/lib/dia";
import type { Serie } from "@/lib/entreno-datos";
import EntrenoHecho from "@/lib/EntrenoHecho";
import { Atras, Campo, Fila, Lista, Pestanas } from "../../../ui";
import { Boton } from "../../../Cliente";
import Campos, { type Datos } from "../../../datos/Campos";
import { anular, borrarCliente, borrarNota, congelar, guardarDatos, guardarUbicacion, nuevoPago, ponerNota, cancelarSuscripcion, anularEnlace } from "../acciones";
import { enlaceOferta } from "@/lib/cobros";
import { CamposTarifa } from "../Campos";
import { huecosDe, huecosFijos } from "@/lib/fijas";
import { descuentosActivos, tarifasActivas, ubicacionesActivas } from "../tarifas";
import { TIPOS } from "../tipos";
import Bono from "./Bono";
import Cobrar from "../../pagos/Cobrar";
import ReservasCliente, { type ReservaFila } from "./Reservas";
import Acceso from "./Acceso";
import Ordenable from "../../../Ordenar";
import CrearRutina from "./CrearRutina";
import Actividad from "./Actividad";
import { sinAgotadas } from "@/lib/sinAgotadas";
import { actividadDe } from "./actividadDe";
import Estadisticas from "./Estadisticas";
import HistorialEntrenos from "./HistorialEntrenos";
import { historialDe, resumenEntrenos } from "./resumenEntrenos";

const PESTANAS = ["inicio", "reservas", "entrenos", "pagos", "ajustes", "actividad"] as const;

export default async function Ficha({ params, searchParams }: PageProps<"/admin/clientes/[id]">) {
  const q = await admin("Clientes");
  const { db } = q;
  const { id } = await params;
  await exigirCliente(q, id);
  const sp = await searchParams;
  const v = PESTANAS.find((p) => p === sp.v) ?? "inicio";
  const { data: p } = await db.from("profiles").select("*").eq("id", id).maybeSingle();
  const { data: antes } = p?.email ? await db.from("personas_anteriores").select("baja_en, hizo_prueba").ilike("email", p.email).maybeSingle() : { data: null };
  if (!p) notFound();
  const oculto = <input type="hidden" name="persona" value={id} />;
  const nombre = [p.nombre, p.apellidos].filter(Boolean).join(" ") || p.email;
  const { data: bonosData } = await db.from("bonos").select("id, servicio, estado, tipo_bono_id, clases_total, clases_restantes, activo_desde, caduca_en, tipos_bono(nombre)").eq("user_id", id).in("estado", ["activo", "en_cola", "agotado"]).order("creado_en");
  const bonos = sinAgotadas((bonosData ?? []) as unknown as { id: string; estado: string; clases_total: number; clases_restantes: number; caduca_en: string | null; activo_desde: string | null; tipo_bono_id: string; servicio: string; tipos_bono: { nombre: string } | null }[]);
  const [{ data: bolsas }, { data: discs }] = await Promise.all([
    bonos.length ? db.from("bono_creditos").select("bono_id, disciplina_id, total").in("bono_id", bonos.map((b) => b.id)) : Promise.resolve({ data: [] }),
    db.from("disciplinas").select("id, nombre"),
  ]);
  const nombreDisc = new Map((discs ?? []).map((d) => [d.id as string, d.nombre as string]));
  const pools = new Map<string, { clave: string; nombre: string; quedan: number; total: number }[]>();
  const futuras = await porVenir(bonos.map((b) => b.id));
  for (const x of bolsas ?? []) {
    const { data: q } = await db.rpc("bono_pool_restantes", { p_bono: x.bono_id, p_disc: x.disciplina_id });
    pools.set(x.bono_id, [...(pools.get(x.bono_id) ?? []), { clave: x.disciplina_id ?? "libre", nombre: x.disciplina_id ? (nombreDisc.get(x.disciplina_id) ?? "Clases") : "Libres", quedan: Number(q ?? 0), total: Number(x.total) }]);
  }
  // «3 de 5 realizadas»: las ya hechas; las reservadas para más adelante se indican aparte.
  const hechas = (total: number, quedan: number, k: string) => Math.max(0, total - quedan - (futuras.get(k) ?? 0));
  const desc = (b: (typeof bonos)[number]) => (b.servicio === "online" ? "Online" : (pools.get(b.id)?.length ? pools.get(b.id)!.map((p) => `${p.nombre}: ${hechas(p.total, p.quedan, `${b.id}|${p.clave}`)} de ${p.total} realizadas · quedan ${p.total - hechas(p.total, p.quedan, `${b.id}|${p.clave}`)}`).join(" · ") : `${hechas(b.clases_total, b.clases_restantes, b.id)} de ${b.clases_total} realizadas · quedan ${b.clases_total - hechas(b.clases_total, b.clases_restantes, b.id)}`) + (futuras.get(b.id) ? ` (${futuras.get(b.id)} reservada${futuras.get(b.id) === 1 ? "" : "s"})` : "")) + (b.caduca_en ? ` · hasta el ${fecha(b.caduca_en)}` : "") + (b.estado === "en_cola" ? " · en espera" : "");

  // «Del 19 nov al 18 dic»: desde cuándo hasta cuándo tiene la tarifa.
  const periodo = (b: (typeof bonos)[number]) => b.activo_desde
    ? (b.caduca_en ? `Del ${fecha(b.activo_desde)} al ${fecha(b.caduca_en)}` : `Desde el ${fecha(b.activo_desde)} · sin fecha de fin`)
    : (b.caduca_en ? `Hasta el ${fecha(b.caduca_en)}` : "Sin fecha de fin");

  let cuerpo: React.ReactNode = null;

  if (v === "inicio") {
    const { data: notas } = await db.from("notas_cliente").select("id, titulo, texto, creado_en").eq("user_id", id).order("creado_en", { ascending: false });
    const { data: suyas } = await db.from("reservas").select("bono_id, estado, asistencia").eq("user_id", id).limit(1000);
    cuerpo = (
      <>
        <h2>Tarifa</h2>
        {bonos.filter((b) => b.servicio !== "online").map((b) => {
          const bolsa = pools.get(b.id);
          const cuentas = bolsa?.length ? bolsa.map((x) => ({ k: `${b.id}|${x.clave}`, n: x.nombre, total: x.total, quedan: x.quedan })) : [{ k: b.id, n: "", total: b.clases_total, quedan: b.clases_restantes }];
          return cuentas.map((c) => {
            const usadas = hechas(c.total, c.quedan, c.k);
            const perdidas = c.n ? 0 : Math.min(usadas, (suyas ?? []).filter((x) => x.bono_id === b.id && (x.estado === "cancelada_tarde" || (x.estado === "reservada" && x.asistencia === "no_asistio"))).length);
            const reservadas = futuras.get(c.k) ?? 0;
            const libres = c.total - usadas - reservadas;
            return (
              <Link className="tarj con-aro" key={c.k} href={`/admin/clientes/${id}?v=pagos`}>
                <Aro hechas={usadas - perdidas} perdidas={perdidas} total={c.total} />
                <span>
                  <b>{b.tipos_bono?.nombre ?? "Tarifa"}{c.n ? ` · ${c.n}` : ""}</b>
                  <small>{usadas - perdidas} {usadas - perdidas === 1 ? "hecha" : "hechas"}{perdidas ? ` · ${perdidas} perdida${perdidas === 1 ? "" : "s"}` : ""}{reservadas ? ` · ${reservadas} reservada${reservadas === 1 ? "" : "s"}` : ""} · {libres} por reservar</small>
                  <small>{b.estado === "en_cola" ? "En espera" : ""}{b.estado === "en_cola" ? " · " : ""}{periodo(b)}</small>
                </span>
              </Link>
            );
          });
        })}
        {(!bonos.length || bonos.some((b) => b.servicio === "online")) && <Lista vacio="Sin tarifa">{bonos.filter((b) => b.servicio === "online").map((b) => <Fila key={b.id} href={`/admin/clientes/${id}?v=pagos`} t={b.tipos_bono?.nombre} s={(b.estado === "en_cola" && b.activo_desde && Date.parse(b.activo_desde) > Date.now() ? `Empieza el ${fecha(b.activo_desde)} · ` : "") + desc(b)} />)}</Lista>}
        <Link className="b" href={`/admin/clientes/${id}?v=pagos&nueva=1`} style={{ display: "inline-block", margin: "4px 0 12px" }}>{bonos.length ? "+ Añadir otra tarifa" : "+ Añadir tarifa"}</Link>
        <h2>Notas privadas (lesiones, etc.)</h2>
        <details className="capsula"><summary>+ Nota nueva</summary>
          <form action={ponerNota} className="linea" style={{ marginBottom: 10 }}>{oculto}<input className="in" name="texto" placeholder="Escribe la nota" aria-label="Nueva nota" required /><Boton clase="b s">Guardar</Boton></form>
        </details>
        <Lista vacio="Sin notas">
          {(notas ?? []).map((n) => (
            <Fila key={n.id} t={n.titulo || fecha(n.creado_en)} s={n.texto} d={<form action={borrarNota}>{oculto}<input type="hidden" name="id" value={n.id} /><Boton clase="b x" confirma="¿Borrar la nota?" etiqueta="Borrar nota">✕</Boton></form>} />
          ))}
        </Lista>
        <h2>Datos</h2>
        <Correo persona={id} correo={p.email} />
        <form action={guardarDatos}>{oculto}<Campos d={p as Datos} /><Boton clase="b ancho">Guardar</Boton></form>
      </>
    );
  }

  if (v === "reservas") {
    const { data } = await db.from("reservas").select("id, estado, asistencia, clase_devuelta, quitada_por, bono_id, sesiones_clase!inner(empieza_en, tipos_clase(nombre))").eq("user_id", id).order("creado_en", { ascending: false }).limit(1000);
    type R = { id: string; estado: string; asistencia: string | null; clase_devuelta: boolean | null; quitada_por: string | null; bono_id: string | null; sesiones_clase: { empieza_en: string; tipos_clase: { nombre: string } | null } };
    // eslint-disable-next-line react-hooks/purity
    const ahora = Date.now();
    // De la más reciente a la más antigua.
    const filas: ReservaFila[] = ((data ?? []) as unknown as R[])
      .sort((a, b) => b.sesiones_clase.empieza_en.localeCompare(a.sesiones_clase.empieza_en))
      .map((x) => {
        const cuando = x.sesiones_clase.empieza_en;
        const reservada = x.estado === "reservada";
        const devuelta = !reservada && !!x.clase_devuelta;
        return {
          id: x.id, dia: clave(cuando), titulo: x.sesiones_clase.tipos_clase?.nombre ?? "Clase", cuando: `${diaLargo(cuando)} · ${hora(cuando)}`, bono: x.bono_id ?? "", devuelta,
          estado: reservada ? (Date.parse(cuando) > ahora ? "proxima" : x.asistencia === "no_asistio" ? "novino" : "asistio") : devuelta ? "anulada" : "cancelo",
          quien: reservada ? "" : x.estado === "cancelada_clase" ? "Clase cancelada" : x.quitada_por ? "La quitaste tú" : "",
        };
      });
    const cuentas = bonos.filter((b) => b.servicio !== "online").flatMap((b) => {
      const nombre = b.tipos_bono?.nombre ?? "Tarifa";
      const titulo = b.estado === "en_cola" ? "Siguiente, en espera" : "Tarifa actual";
      const bolsa = pools.get(b.id);
      return (bolsa?.length ? bolsa.map((p) => ({ k: `${b.id}|${p.clave}`, t: `${nombre} · ${p.nombre}`, total: p.total, quedan: p.quedan })) : [{ k: b.id, t: nombre, total: b.clases_total, quedan: b.clases_restantes }])
        .map((x) => ({ ...x, titulo, periodo: periodo(b), lleva: hechas(x.total, x.quedan, x.k), reservadas: futuras.get(x.k) ?? 0 }));
    });
    cuerpo = (
      <>
        {cuentas.map((c) => (
          <div className="tarj" key={c.k}>
            <small>{c.titulo}</small>
            <b style={{ display: "block" }}>{c.t}</b>
            <small style={{ display: "block" }}>{c.periodo}</small>
            Lleva {c.lleva} de {c.total} reservas · le quedan {c.total - c.lleva}{c.reservadas ? ` (${c.reservadas} ya reservada${c.reservadas === 1 ? "" : "s"})` : ""}
            <div className="barra"><i style={{ width: `${(c.lleva / Math.max(1, c.total)) * 100}%` }} /></div>
          </div>
        ))}
        <ReservasCliente persona={id} filas={filas} hoy={hoy()} tarifas={[...bonos].sort((a, b) => ["activo", "en_cola", "agotado"].indexOf(a.estado) - ["activo", "en_cola", "agotado"].indexOf(b.estado)).map((b) => ({ id: b.id, nombre: (b.tipos_bono?.nombre ?? "Tarifa") + (b.estado === "en_cola" ? " (en espera)" : ""), desde: b.activo_desde ? clave(b.activo_desde) : "", hasta: b.caduca_en ? clave(b.caduca_en) : "" }))} />
      </>
    );
  }

  if (v === "entrenos") {
    if (typeof sp.entreno === "string") {
      const { data: e } = await db.from("entrenos").select("nombre_sesion, empezado_en, resumen").eq("id", sp.entreno).eq("user_id", id).maybeSingle();
      if (!e) notFound();
      const { data: series } = await db.from("entreno_series").select("*").eq("entreno_id", sp.entreno).order("orden_ejercicio").order("numero");
      cuerpo = <><Atras href={`/admin/clientes/${id}?v=entrenos&s=historial`} /><h2>{e.nombre_sesion} · {diaLargo(e.empezado_en)}</h2><EntrenoHecho graficas={(await historialDe(id)).ejercicios} series={(series ?? []) as Serie[]} resumen={e.resumen as { valoracion?: string; esfuerzo?: number } | null} /></>;
    } else {
      const s = sp.s === "historial" || sp.s === "estadisticas" ? sp.s : "rutinas";
      const sub = (
        <div className="selector">
          {([["rutinas", "Rutinas"], ["historial", "Historial"], ["estadisticas", "Estadísticas"]] as const).map(([k, t]) => <Link key={k} href={`/admin/clientes/${id}?v=entrenos&s=${k}`} aria-current={s === k ? "page" : undefined}>{t}</Link>)}
        </div>
      );
      let dentro: React.ReactNode;
      if (s === "estadisticas") {
        dentro = <Estadisticas entrenos={await resumenEntrenos(id)} hoy={hoy()} />;
      } else if (s === "historial") {
        const h = await historialDe(id);
        dentro = <HistorialEntrenos persona={id} sesiones={h.sesiones} ejercicios={h.ejercicios} />;
      } else {
        const [{ data: suyas }, { data: modelos }] = await Promise.all([
          db.from("rutinas").select("id, nombre, estado").eq("user_id", id).order("creado_en", { ascending: false }),
          db.from("rutinas").select("id, nombre, etiquetas").is("user_id", null).eq("clase", "programa").order("nombre"),
        ]);
        const fila = (r: { id: unknown; nombre: unknown; estado: unknown }) => <Fila key={r.id as string} href={`/admin/entreno/${r.id}`} t={r.nombre as string} d={<span className={"pill " + (r.estado === "publicada" ? "ok" : "n")}>{r.estado === "publicada" ? "Activa" : r.estado === "historial" ? "Antigua" : "Borrador"}</span>} />;
        const otras = (suyas ?? []).filter((r) => r.estado !== "publicada");
        dentro = (
          <>
            <CrearRutina persona={id} modelos={(modelos ?? []).map((m) => ({ id: m.id as string, nombre: m.nombre as string, etiquetas: (m.etiquetas as string[] | null) ?? [] }))} />
            <p><small>Días en los que quiere entrenar: <b>{await db.from("profiles").select("dias_entreno").eq("id", id).maybeSingle().then(({ data }) => ((data?.dias_entreno as number[] | null) ?? []).map((d) => ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"][d - 1]).join(", ") || "sin elegir")}</b></small></p>
            <h2>Activas</h2>
            <Lista vacio="Sin rutina activa">{(suyas ?? []).filter((r) => r.estado === "publicada").map(fila)}</Lista>
            {otras.length > 0 && <details><summary>Borradores y antiguas ({otras.length})</summary><Lista>{otras.map(fila)}</Lista></details>}
          </>
        );
      }
      cuerpo = <>{sub}{dentro}</>;
    }
  }

  if (v === "pagos") {
    const esDia = (x: unknown) => (typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : "");
    const desdeP = esDia(sp.desde);
    const hastaP = esDia(sp.hasta);
    // Las suscripciones que ya toca renovar se renuevan antes de enseñar los pagos.
    await db.rpc("renovar_suscripciones");
    const { data: subs } = await db.from("ofertas").select("id, cuota_centimos, renueva_en, cada, periodo, tipos_bono(nombre)").eq("cliente_id", id).eq("renueva", true).eq("estado", "aceptada").is("cancelada_en", null);
    const { data } = await db.from("pagos").select("id, importe_centimos, metodo, estado, creado_en, pagado_en, bono_id, cuota_n, cuotas_total, vence_en, es_matricula, nota, bonos!pagos_bono_id_fkey(tipos_bono(nombre))").eq("user_id", id).neq("estado", "anulado").order("creado_en", { ascending: false });
    const tarifas = await tarifasActivas();
    const { data: esperando } = await db.from("ofertas").select("id, token, cuota_centimos, renueva, cada, periodo, tipos_bono(nombre)").eq("cliente_id", id).eq("estado", "enviada").gt("caduca_en", new Date().toISOString());
    const enlaces = await Promise.all(((esperando ?? []) as unknown as { id: string; token: string; cuota_centimos: number; renueva: boolean; cada: number; periodo: string; tipos_bono: { nombre: string } | null }[]).map(async (x) => ({ ...x, enlace: await enlaceOferta(x.token) })));
    type Cuota = { bono_id: string | null; estado: string; importe_centimos: number; cuota_n: number | null; cuotas_total: number | null; bonos: { tipos_bono: { nombre: string } | null } | null };
    // Lo que se paga en varias veces: una tarjeta con una raya por pago.
    const planes = new Map<string, Cuota[]>();
    for (const p of (data ?? []) as unknown as Cuota[]) if (p.bono_id && (p.cuotas_total ?? 0) > 1) planes.set(p.bono_id, [...(planes.get(p.bono_id) ?? []), p]);
    cuerpo = (
      <>
      {enlaces.map((x) => (
        <div className="tarj" key={x.id}>
          <small>Pendiente de que pague (Stripe)</small>
          <b style={{ display: "block" }}>{x.tipos_bono?.nombre ?? "Tarifa"}</b>
          <small>{euro(x.cuota_centimos)}{x.renueva ? ` ${cadaTexto(x.cada, x.periodo)}` : ""}</small>
          <p style={{ overflowWrap: "anywhere" }}><small>{x.enlace}</small></p>
          <form action={anularEnlace}><input type="hidden" name="persona" value={id} /><input type="hidden" name="id" value={x.id} /><Boton clase="b x">Anular enlace</Boton></form>
        </div>
      ))}
      {((subs ?? []) as unknown as { id: string; cuota_centimos: number; renueva_en: string | null; cada: number; periodo: string; tipos_bono: { nombre: string } | null }[]).map((x) => (
        <div className="tarj" key={x.id}>
          <small>Suscripción activa</small>
          <b style={{ display: "block" }}>{x.tipos_bono?.nombre ?? "Tarifa"}</b>
          <small>{euro(x.cuota_centimos)} {cadaTexto(x.cada, x.periodo)}{x.renueva_en ? ` · se renueva el ${fecha(x.renueva_en)}` : ""}</small>
          <details className="quitar"><summary>Cancelar suscripción</summary>
            <form action={cancelarSuscripcion}><input type="hidden" name="persona" value={id} /><input type="hidden" name="id" value={x.id} /><Boton clase="b x">Sí, cancelar</Boton></form>
          </details>
        </div>
      ))}
      {[...planes].filter(([, cuotas]) => cuotas.some((p) => p.estado === "pendiente")).map(([bono, cuotas]) => {
        const total = cuotas[0].cuotas_total!;
        const pagadas = cuotas.filter((p) => p.estado === "pagado").length;
        return (
          <div className="tarj" key={bono}>
            <small>Suscripción activa</small>
            <b style={{ display: "block" }}>{cuotas[0].bonos?.tipos_bono?.nombre ?? "Tarifa"}</b>
            <div className="rayas" role="img" aria-label={`${pagadas} de ${total} pagos hechos`}>{Array.from({ length: total }, (_, i) => <i key={i} className={i < pagadas ? "on" : ""} />)}</div>
            <small>{pagadas} de {total} pagos · {euro(cuotas[0].importe_centimos)} cada uno</small>
          </div>
        );
      })}
      <details className="capsula" open={sp.nueva === "1"}><summary>+ Añadir tarifa o pago</summary>
        <form action={nuevoPago} className="tarj">{oculto}<CamposTarifa tarifas={tarifas} hoy={hoy()} descuentos={await descuentosActivos()} huecos={await huecosFijos()} marcados={await huecosDe(id)} /><Boton clase="b ancho">Guardar</Boton></form>
      </details>
      <Fechas desde={desdeP} hasta={hastaP} ocultos={{ v: "pagos" }} quitar={`/admin/clientes/${id}?v=pagos`} />
      <Ordenable>
        {((data ?? []).filter((x) => { const d = clave((x.pagado_en ?? x.vence_en ?? x.creado_en) as string); return (!desdeP || d >= desdeP) && (!hastaP || d <= hastaP); }) as unknown as { id: string; importe_centimos: number; metodo: string; estado: string; creado_en: string; pagado_en: string | null; cuota_n: number | null; cuotas_total: number | null; vence_en: string | null; es_matricula: boolean; nota: string | null; bonos: { tipos_bono: { nombre: string } | null } | null }[]).map((x) => (
          <div className="fila pulsable cobro" key={x.id}>
            <a className="cubre" href={`/admin/pagos/${x.id}?de=ficha`} aria-label="Editar el pago" />
            <div><span className={"pill " + (x.estado === "pagado" ? "ok" : "mal")}>{x.estado === "pagado" ? "Pagado" : "Pendiente de pago"}</span><b>{x.es_matricula ? `${x.nota ?? "Matrícula"} · ` : ""}{x.bonos?.tipos_bono?.nombre ?? "Pago"} · {euro(x.importe_centimos)}{x.cuotas_total && x.cuotas_total > 1 ? ` · cuota ${x.cuota_n} de ${x.cuotas_total}` : ""}</b><small>{x.estado === "pagado" ? `El ${fecha(x.pagado_en ?? x.creado_en)} · ${x.metodo}` : x.vence_en ? `Vence el ${fecha(x.vence_en)}` : `Pendiente desde el ${fecha(x.creado_en)}`}</small></div>
            <span className="acc">
              {x.estado === "pendiente" ? <Cobrar persona={id} id={x.id} importe={x.importe_centimos} hoy={hoy()} ahora={hora(new Date().toISOString())} /> : <a className="pill igual" href={`/pagos/recibo/${x.id}`}>Recibo</a>}
              <form action={anular}>{oculto}<input type="hidden" name="id" value={x.id} /><Boton clase="b x igual" confirma={x.estado === "pagado" ? "¿Anular este cobro? Se creará una factura rectificativa." : "¿Anular este pago pendiente? No se crea ninguna factura."}>Anular</Boton></form>
            </span>
          </div>
        ))}
        {!data?.length && <div className="fila"><small>Sin pagos</small></div>}
      </Ordenable>
      </>
    );
  }

  // Lo que ha hecho el alumno/a y cuándo (lo que cambia el equipo está en Equipo → Historial).
  if (v === "actividad") cuerpo = <Actividad filas={await actividadDe(id)} />;

  if (v === "ajustes") {
    const { data: cc } = await db.from("cliente_centros").select("centros").eq("user_id", id).maybeSingle();
    const miCentro = ((cc?.centros as string[] | undefined) ?? [])[0] ?? "";
    const { data: tipos } = await db.from("tipos_bono").select("id, nombre, servicio").eq("activo", true).order("orden");
    const lista = (tipos ?? []).map((t) => ({ id: t.id as string, nombre: t.nombre as string, online: t.servicio === "online" }));
    cuerpo = (
      <>
        <h2>Qué tiene</h2>
        {bonos.length === 0 && <Lista vacio="Sin tarifa" />}
        {bonos.map((b) => (
          <Bono key={b.id} persona={id} b={{ id: b.id, nombre: b.tipos_bono?.nombre ?? "Tarifa", resumen: desc(b), tipo: b.tipo_bono_id, desde: b.activo_desde ? clave(b.activo_desde) : "", hasta: b.caduca_en ? clave(b.caduca_en) : "", quedan: b.clases_restantes + (futuras.get(b.id) ?? 0), online: b.servicio === "online", pools: (pools.get(b.id) ?? []).map((p) => ({ ...p, quedan: p.quedan + (futuras.get(`${b.id}|${p.clave}`) ?? 0) })) }}
            tarifas={lista.some((t) => t.id === b.tipo_bono_id) ? lista : [{ id: b.tipo_bono_id, nombre: b.tipos_bono?.nombre ?? "Actual", online: b.servicio === "online" }, ...lista]} />
        ))}
        <Link className="b" href={`/admin/clientes/${id}?v=pagos&nueva=1`} style={{ display: "inline-block", margin: "4px 0 12px" }}>{bonos.length ? "+ Añadir otra tarifa" : "+ Añadir tarifa"}</Link>
        <h2>Ubicación</h2>
        <form action={guardarUbicacion}>{oculto}<span className="in-l"><select name="ubicacion_id" defaultValue={miCentro} aria-label="Ubicación"><option value="">Sin ubicación</option>{(await ubicacionesActivas()).map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}</select></span><Boton clase="b s">Guardar</Boton></form>
        <h2>Textos legales aceptados</h2>
        <p>Uso de su imagen: <b>{{ si: "Sí, lo acepta", no: "No lo acepta", sin: "Sin responder todavía" }[await usoImagen(id).then((x) => (x === null ? "sin" : x ? "si" : "no"))]}</b></p>
        <Lista vacio="Todavía no ha aceptado ninguno">{(await firmadosPor(id)).map((x) => <Fila key={x.id} t={x.nombre} s={`Aceptado el ${fecha(clave(x.firmado_en))}`} href={`/perfil/textos/${x.id}`} />)}</Lista>
        <h2>Acceso a CalisCoach</h2>
        <Acceso persona={id} />
        <h2>Congelar (lesión, viaje…)</h2>
        {p.congelado ? (
          <form action={congelar}>{oculto}<input type="hidden" name="fin" value="1" /><p><small>Congelado/a{p.congelado_hasta ? ` hasta el ${fecha(clave(p.congelado_hasta))}` : ""}: {p.congelado_motivo}</small></p><Boton clase="b s">Descongelar</Boton></form>
        ) : (
          <form action={congelar}>{oculto}<div className="dos"><Campo n="motivo" t="Motivo" /><Campo n="hasta" t="Hasta (opcional)" type="date" /></div><Boton clase="b s">Congelar</Boton></form>
        )}
        <form action={borrarCliente} style={{ marginTop: 24 }}>{oculto}<Boton clase="b rojo" confirma="¿Borrar a esta persona? No se puede deshacer. Se conservan sus pagos y sus reservas pasadas.">Borrar cliente</Boton></form>
      </>
    );
  }

  return (
    <>
      <Atras href="/admin/clientes" t="Clientes" />
      <h1 className="quien"><Avatar grande nombre={nombre} url={(await fotosDe([id])).get(id)} />{nombre} <span className={"pill " + (TIPOS[p.congelado ? "congelado" : p.rol]?.[1] ?? "n")}>{TIPOS[p.congelado ? "congelado" : p.rol]?.[0] ?? p.rol}</span></h1>
      {antes && <p className="nota-antes">Ya estuvo antes (se fue el {fecha(antes.baja_en)}){antes.hizo_prueba ? " · ya hizo la clase de prueba" : ""}</p>}
      <Pestanas actual={v} items={PESTANAS.map((x) => [x, x[0].toUpperCase() + x.slice(1), `/admin/clientes/${id}?v=${x}`])} />
      {cuerpo}
    </>
  );
}

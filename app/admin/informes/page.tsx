import Link from "next/link";
import { yo } from "@/lib/yo";
import { euro, fecha } from "@/lib/dia";
import { Pestanas } from "../../ui";
import Anillo, { type Parte } from "./Anillo";
import Fechas from "./Fechas";
import Ventana, { type LineaV } from "./Ventana";
import { AltasBajas, Barras, Mapa } from "./Graficos";
import { cargar, TABS, type Datos } from "./datos";
import { colorServicio, nombreServicio, whatsapp } from "./servicios";

const PALETA = ["#2563eb", "#7c3aed", "#0d9488", "#eda100", "#e34948", "#4a3aa7"];
const COLOR_RIESGO = "#e34948";

function Tarjeta({ id, titulo, sub, children }: { id?: string; titulo: string; sub?: string; children: React.ReactNode }) {
  return <section id={id} className="tarj inf-tarj"><h3>{titulo}</h3>{sub && <p className="sub">{sub}</p>}{children}</section>;
}
function Cmp(ahoraV: number, antes: number, texto = "frente al periodo anterior"): { pie: string; tono?: "sube" | "baja" } {
  if (!antes) return { pie: ahoraV ? "Antes: 0" : "Igual que antes" };
  const p = Math.round(((ahoraV - antes) / Math.abs(antes)) * 100);
  return { pie: `${p > 0 ? "▲" : p < 0 ? "▼" : "="} ${Math.abs(p)} % ${texto}`, tono: p > 0 ? "sube" : p < 0 ? "baja" : undefined };
}
const Pct = (v: number, t: number) => (t ? `${Math.round((v / t) * 100)} %` : "—");
const linPago = (d: Datos) => (p: Datos["pagos"]["cobros"][number]): LineaV => ({ t: (p.user_id && d.nombre.get(p.user_id)) || p.persona_nombre || "Cliente borrado/a", s: `${fecha(p.pagado_en ?? p.creado_en)} · ${d.pagos.tarifaDe(p)}`, d: euro(p.importe_centimos), href: p.user_id ? d.ficha(p.user_id) : undefined });
const primerNombre = (n: string) => n.split(" ")[0];

export default async function Informes({ searchParams }: PageProps<"/admin/informes">) {
  const d = await cargar(await searchParams);
  const { esAdmin } = await yo();
  const { tab, r, serv, desde, hasta } = d;
  const q = (o: Record<string, string>) => `/admin/informes?${new URLSearchParams({ t: tab, r, ...(serv ? { s: serv } : {}), ...(r === "custom" ? { d: desde, h: hasta } : {}), ...o }).toString()}`;
  const fmt = (x: string) => new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(x + "T12:00:00Z"));
  return (
    <>
      <div className="inf-cab">
        <h1>Informes</h1>
        <Fechas r={r} d={desde} h={hasta} t={tab} s={serv} />
      </div>
      <Pestanas actual={tab} items={TABS.map(([k, x]) => [k, x, q({ t: k })] as [string, string, string])} />
      <p className="inf-periodo">{fmt(desde)} – {fmt(hasta)}{serv ? ` · ${nombreServicio(serv)}` : ""}</p>
      {tab === "resumen" && <Resumen d={d} q={q} />}
      {tab === "clientes" && <Clientes d={d} />}
      {tab === "ingresos" && <Ingresos d={d} />}
      {tab === "reservas" && <Reservas d={d} />}
      {tab === "entreno" && <Entreno d={d} />}
      {esAdmin && <div className="tarj" style={{ marginTop: 14 }}><b style={{ display: "block" }}>Descargar todos los datos</b><p><small>Copia completa. Guárdala en un sitio seguro: lleva datos personales.</small></p><a className="b s" href="/admin/ajustes/copia" download style={{ display: "inline-block" }}>Descargar</a></div>}
    </>
  );
}

// ───────── Resumen ─────────
function Resumen({ d, q }: { d: Datos; q: (o: Record<string, string>) => string }) {
  const { pagos, clientes: c, reservas: rs, entreno: en, nombre, ficha } = d;
  const cn = Cmp(pagos.neto, pagos.netoPrev);
  const ca = Cmp(c.activos.length, c.activosPrev);
  const cab = Cmp(c.altas.length, c.altasPrev, "altas frente al periodo anterior");
  const revisar = [
    { t: "Pagos pendientes de cobrar", s: (() => { const n = new Set(pagos.pendientes.map((p) => p.user_id)).size; return `${n} ${n === 1 ? "persona" : "personas"} con un pago sin cobrar`; })(), v: euro(pagos.pendientes.reduce((x, p) => x + p.importe_centimos, 0)), color: "#e34948", href: q({ t: "ingresos" }) + "#movimientos", n: pagos.pendientes.length },
    { t: "Sin venir ni entrenar", s: `${c.riesgo.length} ${c.riesgo.length === 1 ? "alumno/a" : "alumnos/as"} con señales de abandono`, v: String(c.riesgo.length), color: "#eda100", href: q({ t: "clientes" }) + "#riesgo", n: c.riesgo.length },
    { t: "Bonos que caducan en 7 días", s: "Momento de proponer la renovación", v: String(rs.caducan7.length), color: "#7c3aed", href: q({ t: "reservas" }) + "#quedauna", n: rs.caducan7.length },
    { t: "Les queda 1 clase", s: "El mejor momento para renovar", v: String(rs.quedaUna.length), color: "#2563eb", href: q({ t: "reservas" }) + "#quedauna", n: rs.quedaUna.length },
    { t: "Sin entrenar en 7 días (online)", s: "Escríbeles antes de que se enfríen", v: String(en.sinEntrenar.length), color: "#0d9488", href: q({ t: "entreno" }) + "#sinentrenar", n: en.sinEntrenar.length },
    { t: "Clases con lista de espera", s: "Hay demanda que no ha entrado", v: String(rs.conEspera.length), color: "#4a3aa7", href: q({ t: "reservas" }) + "#espera", n: rs.conEspera.length },
  ].filter((x) => x.n > 0);

  // Informe escrito con lo que dicen los datos
  const frases: string[] = [];
  if (pagos.neto || pagos.netoPrev) frases.push(`Has ingresado ${euro(pagos.neto)} netos${pagos.netoPrev ? `, un ${Math.abs(Math.round(((pagos.neto - pagos.netoPrev) / Math.abs(pagos.netoPrev)) * 100))} % ${pagos.neto >= pagos.netoPrev ? "más" : "menos"} que en el periodo anterior` : ""}.`);
  const porServ = new Map<string, number>();
  for (const p of pagos.cobros) porServ.set(pagos.servicioDeP(p), (porServ.get(pagos.servicioDeP(p)) ?? 0) + p.importe_centimos);
  const mejor = [...porServ.entries()].sort((a, b) => b[1] - a[1])[0];
  if (mejor && pagos.bruto) frases.push(`El servicio que más aporta es ${nombreServicio(mejor[0])}: ${euro(mejor[1])} (${Math.round((mejor[1] / pagos.bruto) * 100)} % de lo cobrado).`);
  frases.push(`Hay ${c.activos.length} ${c.activos.length === 1 ? "cliente activo" : "clientes activos"}: ${c.altas.length} ${c.altas.length === 1 ? "alta" : "altas"} y ${c.bajas.length} ${c.bajas.length === 1 ? "baja" : "bajas"} en el periodo${c.altas.length > c.bajas.length ? " (entran más de los que se van)" : c.bajas.length > c.altas.length ? " (se van más de los que entran: conviene revisar)" : ""}.`);
  if (rs.llenas.length) {
    const nom = (k: string) => { const [dd, h] = k.split(" "); return `${["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"][+dd]} a las ${h}`; };
    const top = rs.llenas[0], bajo = rs.llenas[rs.llenas.length - 1];
    frases.push(`La clase más llena es la del ${nom(top.k)} (${top.v} %)${rs.llenas.length > 1 ? ` y la más vacía la del ${nom(bajo.k)} (${bajo.v} %)` : ""}.`);
  }
  if (rs.rankingFaltas[0]) frases.push(`Quien más plazas deja vacías: ${nombre.get(rs.rankingFaltas[0].u) ?? "—"} (${rs.rankingFaltas[0].total} ${rs.rankingFaltas[0].total === 1 ? "vez" : "veces"}).`);
  if (en.periodo.length) frases.push(`Se han hecho ${en.periodo.length} entrenos online; ${Pct(en.hechos.length, en.periodo.length)} se terminaron.`);
  if (c.riesgo.length) frases.push(`${c.riesgo.length === 1 ? "1 persona está" : `${c.riesgo.length} personas están`} en riesgo de irse; la más urgente es ${nombre.get(c.riesgo[0].id)} (${c.riesgo[0].motivo.toLowerCase()}).`);

  const linPagos: LineaV[] = pagos.cobros.map((p) => ({ t: (p.user_id && nombre.get(p.user_id)) || p.persona_nombre || "Cliente borrado/a", s: `${fecha(p.pagado_en)} · ${pagos.tarifaDe(p)}`, d: euro(p.importe_centimos), href: p.user_id ? ficha(p.user_id) : undefined }));
  const linAct: LineaV[] = c.activos.map((x) => ({ t: x.nombreCompleto, s: x.plan, href: ficha(x.id) }));
  const linAB: LineaV[] = [...c.altas.map((x) => ({ t: x.nombreCompleto, s: "Alta · primera compra", d: "+1", href: ficha(x.id) })), ...c.bajas.map((x) => ({ t: x.nombreCompleto, s: "Baja · no renovó", d: "−1", href: ficha(x.id) }))];
  return (
    <>
      <div className="stats">
        <Ventana titulo="Ingresos netos" valor={euro(pagos.neto)} pie={cn.pie} tono={cn.tono} lineas={linPagos} />
        <Ventana titulo="Clientes activos" valor={String(c.activos.length)} pie={ca.pie} tono={ca.tono} lineas={linAct} />
        <Ventana titulo="Altas y bajas" valor={`+${c.altas.length} / −${c.bajas.length}`} pie={cab.pie} tono={cab.tono} lineas={linAB} />
      </div>
      <Tarjeta titulo="Para revisar" sub="Lo urgente, sin buscarlo en cada pestaña">
        <div className="revisar">
          {revisar.map((x) => <Link key={x.t} href={x.href} className="fila"><i style={{ background: x.color }} /><span><b>{x.t}</b><small>{x.s}</small></span><b className="v">{x.v}</b><span className="gris">›</span></Link>)}
          {!revisar.length && <small className="gris">Nada urgente. Todo en orden.</small>}
        </div>
      </Tarjeta>
      <Tarjeta titulo="Lo que dicen los datos" sub="Resumen escrito del periodo elegido">
        <ul className="frases">{frases.map((f) => <li key={f}>{f}</li>)}</ul>
      </Tarjeta>
    </>
  );
}

// ───────── Clientes ─────────
function Clientes({ d }: { d: Datos }) {
  const { clientes: c, ficha } = d;
  const servParts: Parte[] = [...c.porServicioCli.entries()].map(([k, s]) => ({ t: nombreServicio(k), color: colorServicio(k), v: s.size }));
  const tarifas = [...c.porTarifaCli.entries()].sort((a, b) => b[1].size - a[1].size);
  const n = c.activos.length;
  const permLin: LineaV[] = [...c.activos].sort((a, b) => (c.mesesDe.get(b.id) ?? 0) - (c.mesesDe.get(a.id) ?? 0)).map((x) => ({ t: x.nombreCompleto, s: x.plan, d: `${(c.mesesDe.get(x.id) ?? 0).toFixed(1)} meses`, href: ficha(x.id) }));
  const msg = (nom: string, tipo: "venir" | "entrenar") => `Hola ${primerNombre(nom)}, ¡te echamos de menos! Hace tiempo que no te vemos ${tipo === "venir" ? "por clase" : "entrenar"}. ¿Cómo estás? Cuando quieras, te ayudo a retomar. 💪`;
  return (
    <>
      <div className="stats">
        <Ventana titulo="Activos" valor={String(n)} pie="únicos, sin duplicar" lineas={c.activos.map((x) => ({ t: x.nombreCompleto, s: x.plan, href: ficha(x.id) }))} />
        <Ventana titulo="Nuevos" valor={`+${c.altas.length}`} pie="primera compra" tono="sube" lineas={c.altas.map((x) => ({ t: x.nombreCompleto, s: x.plan, href: ficha(x.id) }))} />
        <Ventana titulo="Bajas" valor={`−${c.bajas.length}`} pie="no renovaron" tono="baja" lineas={c.bajas.map((x) => ({ t: x.nombreCompleto, s: x.email ?? "", href: ficha(x.id) }))} />
      </div>
      <div className="graficos">
        <Anillo titulo="Clientes por tipo" centro={String(c.porTipo.reduce((x, p) => x + p.v, 0))} partes={c.porTipo} />
        <Anillo titulo="Clientes por servicio" centro={String(n)} partes={servParts} />
      </div>
      <Tarjeta titulo="Altas y bajas" sub={`Cada ${c.paso === "dia" ? "día" : c.paso === "semana" ? "semana" : "mes"} del periodo elegido: en verde las altas, en rojo las bajas`}>
        <AltasBajas serie={c.serie} />
      </Tarjeta>
      <div className="graficos">
        <Tarjeta titulo="Permanencia" sub="Cuánto llevan contigo los clientes activos">
          <div className="stats"><Ventana titulo="Media" valor={`${c.permanencia.media.toFixed(1).replace(".", ",")} meses`} pie="desde la primera compra" lineas={permLin} /><Ventana titulo="Más de 6 meses" valor={`${c.permanencia.mas6} %`} pie="de los activos" lineas={permLin.filter((l) => parseFloat(l.d ?? "0") >= 6)} /></div>
          <Barras filas={c.permanencia.tramos.map((t, i) => ({ t: t.t, p: t.p, color: ["#a5bdf6", "#6f95ea", "#3b6ee0", "#1d4cb8"][i] }))} />
        </Tarjeta>
        <Tarjeta titulo="Tarifas contratadas" sub="% de clientes activos en cada tarifa">
          <Barras filas={tarifas.map(([t, s], i) => ({ t, p: Math.round((s.size / Math.max(1, n)) * 100), color: PALETA[i % PALETA.length] }))} />
        </Tarjeta>
      </div>
      <Tarjeta titulo="Renovación por servicio" sub="De los bonos que terminaron en el periodo, cuántos clientes volvieron a comprar">
        <Barras filas={[...c.renov.entries()].map(([k, e]) => ({ t: nombreServicio(k), p: e.fin ? Math.round((e.vuelven / e.fin) * 100) : 0, color: colorServicio(k), extra: `${e.vuelven} de ${e.fin}` }))} />
      </Tarjeta>
      <Tarjeta id="riesgo" titulo="En riesgo de irse" sub="Ordenados por urgencia: un mensaje a tiempo suele salvar la renovación">
        <div className="rank">
          {c.riesgo.slice(0, 8).map((x) => {
            const nom = d.nombre.get(x.id) ?? "";
            const online = x.etiqueta.includes("entrenar");
            const wa = whatsapp(d.cli.get(x.id)?.telefono, msg(nom, online ? "entrenar" : "venir"));
            return (
              <div className="fila" key={x.id}>
                <Link href={ficha(x.id)}><b>{nom}</b><small>{x.motivo}</small></Link>
                <b style={{ color: COLOR_RIESGO }}>{x.etiqueta}</b>
                {wa ? <a className="b s" href={wa} target="_blank" rel="noreferrer">WhatsApp</a> : <small className="gris">Sin teléfono</small>}
              </div>
            );
          })}
          {!c.riesgo.length && <small className="gris">Nadie en riesgo ahora mismo</small>}
        </div>
      </Tarjeta>
      <Tarjeta titulo="Perfil" sub={`Solo para conocer a tu clientela${c.perfil.faltan > 0 ? ` · ${c.perfil.faltan} sin algún dato` : ""}`}>
        <div className="perfil">
          {([["Edad", c.perfil.edad], ["Sexo", c.perfil.sexo], ["País", c.perfil.pais]] as const).map(([t, l]) => <div key={t}><h4>{t}</h4>{l.map((x) => <p key={x.t}><span>{x.t}</span><b>{x.p} %</b></p>)}{!l.length && <small className="gris">Sin datos</small>}</div>)}
        </div>
      </Tarjeta>
    </>
  );
}

// ───────── Ingresos ─────────
function Ingresos({ d }: { d: Datos }) {
  const { pagos, clientes: c, nombre, ficha } = d;
  const lp = linPago(d);
  const din = (t: string, color: string, v: number): Parte => ({ t, color, v, txt: euro(v) });
  const sumaPor = (f: (p: (typeof pagos.cobros)[number]) => string) => { const m = new Map<string, number>(); for (const p of pagos.cobros) m.set(f(p), (m.get(f(p)) ?? 0) + p.importe_centimos); return m; };
  const porServ: Parte[] = [...sumaPor(pagos.servicioDeP).entries()].map(([k, v]) => din(nombreServicio(k), colorServicio(k), v)).filter((p) => p.v > 0);
  const porTarifa: Parte[] = [...sumaPor(pagos.tarifaDe).entries()].map(([k, v], i) => din(k, PALETA[i % PALETA.length], v)).filter((p) => p.v > 0);
  return (
    <>
      <Tarjeta titulo="Ingresos del periodo" sub="Cobrado, no facturado ni prometido">
        <div className="stats">
          <Ventana titulo="Bruto cobrado" valor={euro(pagos.bruto)} pie="antes de devoluciones" lineas={[...pagos.cobros, ...pagos.devueltos].map(lp)} />
          <Ventana titulo="Devoluciones" valor={pagos.devol ? `−${euro(pagos.devol)}` : "0 €"} pie={pagos.bruto ? `${((pagos.devol / pagos.bruto) * 100).toFixed(1).replace(".", ",")} % del bruto` : ""} tono="baja" lineas={pagos.devueltos.map(lp)} />
          <Ventana titulo="Neto" valor={euro(pagos.neto)} pie="lo que se queda" lineas={pagos.cobros.map(lp)} />
          <Ventana titulo="Ingreso medio por cliente" valor={euro(pagos.medio)} pie={`neto ÷ ${c.activos.length} activos`} lineas={c.activos.map((x) => ({ t: x.nombreCompleto, s: x.plan, href: ficha(x.id) }))} />
          <Ventana titulo="Pendiente de cobro" valor={euro(pagos.pendientes.reduce((x, p) => x + p.importe_centimos, 0))} pie="pagos sin cobrar" lineas={pagos.pendientes.map(lp)} />
        </div>
      </Tarjeta>
      <Tarjeta titulo="Descuentos" sub="Lo que has descontado en los pagos cobrados del periodo">
        <div className="stats">
          <Ventana titulo="Total descontado" valor={euro(pagos.descuentoTotal)} pie={pagos.bruto + pagos.descuentoTotal ? `${((pagos.descuentoTotal / (pagos.bruto + pagos.descuentoTotal)) * 100).toFixed(1).replace(".", ",")} % del precio sin descuento` : ""} lineas={pagos.conDescuento.map((p) => ({ ...lp(p), d: `−${euro(p.descuento_centimos ?? 0)}`, s: `${p.descuentos?.nombre ?? "Descuento"} · ${fecha(p.pagado_en)}` }))} />
          <Ventana titulo="Pagos con descuento" valor={String(pagos.conDescuento.length)} pie={Pct(pagos.conDescuento.length, pagos.cobros.length) + " de los pagos"} lineas={pagos.conDescuento.map(lp)} />
        </div>
      </Tarjeta>
      <div className="graficos">
        <Anillo titulo="Descuentos por tipo" centro={euro(pagos.descuentoTotal)} partes={[...pagos.porDescuento.entries()].map(([t, v], i) => din(t, PALETA[i % PALETA.length], v))} />
        <Anillo titulo="Mezcla por servicio" centro={euro(pagos.neto)} partes={porServ} />
        <Anillo titulo="Por tarifa" centro={euro(pagos.bruto)} partes={porTarifa} />
      </div>
      <Tarjeta id="movimientos" titulo="Últimos movimientos" sub="Todos los pagos del periodo">
        <div className="tabla-mov">
          <div className="cab"><span>Alumno/a</span><span>Concepto</span><span>Fecha</span><span>Importe</span><span>Estado</span><span>Factura</span></div>
          {pagos.movimientos.map((p) => (
            <div className="fil" key={p.id}>
              <span>{p.user_id ? <Link href={ficha(p.user_id)}><b>{nombre.get(p.user_id) ?? p.persona_nombre ?? "—"}</b></Link> : <b>{p.persona_nombre ?? "Cliente borrado/a"}</b>}</span>
              <span className="gris">{pagos.tarifaDe(p)}</span><span className="gris">{fecha(p.pagado_en ?? p.creado_en)}</span><b>{euro(p.importe_centimos)}</b>
              <span><i className={`pill ${p.estado === "pagado" ? "bien" : p.estado === "anulado" ? "" : "mal"}`}>{p.estado === "pagado" ? "Pagado" : p.estado === "anulado" ? "Devuelto" : "Pendiente"}</i></span>
              <span className="fact">{(() => { const f = pagos.facturas.get(p.id); if (p.estado === "pendiente") return <small className="gris">—</small>; return <>{p.estado === "anulado" && <a className="b s" href={`/pagos/recibo/${p.id}`} target="_blank" rel="noreferrer">Rectificativa {f?.rectificativa ?? ""}</a>}<a className="b s" href={p.estado === "anulado" ? `/pagos/recibo/${p.id}?tipo=original` : `/pagos/recibo/${p.id}`} target="_blank" rel="noreferrer">{p.estado === "anulado" ? "Original" : "Descargar"} {f?.original ?? ""}</a></>; })()}</span>
            </div>
          ))}
          {!pagos.movimientos.length && <small className="gris">Sin pagos en este periodo</small>}
        </div>
      </Tarjeta>
    </>
  );
}

// ───────── Reservas ─────────
function Reservas({ d }: { d: Datos }) {
  const { reservas: rs, nombre, ficha } = d;
  const tot = rs.rVen.length + rs.rFalta.length + rs.rTarde.length + rs.rTiempo.length;
  const bloque = (t: string, v: number, color: string) => ({ t, p: tot ? Math.round((v / tot) * 100) : 0, color, extra: `${v} reservas` });
  const msgRenov = (nom: string) => `Hola ${primerNombre(nom)}, te queda 1 clase en tu bono. ¿Quieres que te prepare la renovación para que no pierdas el ritmo? 😊`;
  const cancelOtras = rs.canceladasMias.length - rs.cancMin.length - rs.cancLluvia.length;
  return (
    <>
      <div className="inf-dos">
        <Tarjeta titulo="Cuándo se llenan las clases" sub="Ocupación media de cada clase por día y hora. Cuanto más azul, más llena."><Mapa horas={rs.mapa.horas} filas={rs.mapa.filas} /></Tarjeta>
        <Tarjeta titulo="Qué pasa con las reservas" sub="Cada reserva de las clases ya dadas en el periodo y cómo ha acabado">
          <Barras filas={[bloque("Han venido", rs.rVen.length, "#2563eb"), bloque("Cancelaron a tiempo", rs.rTiempo.length, "#93b4f8"), bloque("Cancelaron tarde", rs.rTarde.length, "#a3a8b3"), bloque("No se presentaron", rs.rFalta.length, "#e34948")]} />
          <p className="sub">Ocupación: {Pct(rs.ocupadas, rs.plazas)} · {rs.ocupadas} de {rs.plazas} plazas en {rs.dadas.length} clases</p>
        </Tarjeta>
      </div>
      <div className="inf-tres">
        <Tarjeta titulo="Clases canceladas por ti" sub={`De ${rs.dadas.length + rs.canceladasMias.length} programadas`}>
          <div className="stats">
            <Ventana titulo="Total" valor={String(rs.canceladasMias.length)} pie={Pct(rs.canceladasMias.length, rs.dadas.length + rs.canceladasMias.length)} lineas={rs.canceladasMias.map((s) => ({ t: s.tipos_clase?.nombre ?? "Clase", s: fecha(s.empieza_en), d: s.motivo_cancelacion ?? "Sin motivo" }))} />
            <Ventana titulo="Por mínimo" valor={String(rs.cancMin.length)} pie="menos del mínimo" lineas={rs.cancMin.map((s) => ({ t: s.tipos_clase?.nombre ?? "Clase", s: fecha(s.empieza_en) }))} />
            <Ventana titulo="Por lluvia" valor={String(rs.cancLluvia.length)} pie="sin sitio cubierto" lineas={rs.cancLluvia.map((s) => ({ t: s.tipos_clase?.nombre ?? "Clase", s: fecha(s.empieza_en) }))} />
          </div>
          {cancelOtras > 0 && <small className="gris">{cancelOtras} por otros motivos</small>}
        </Tarjeta>
        <Tarjeta id="espera" titulo="Lista de espera" sub="Demanda que no ha entrado">
          <div className="stats">
            <Ventana titulo="Entraron" valor={String(rs.entraron.length)} pie="desde la lista" lineas={rs.entraron.map((e) => ({ t: nombre.get(e.user_id) ?? "—", s: `${e.s.tipos_clase?.nombre ?? "Clase"} · ${fecha(e.s.empieza_en)}`, href: ficha(e.user_id) }))} />
            <Ventana titulo="Se quedaron fuera" valor={String(rs.fuera.length)} pie="plazas perdidas" tono="baja" lineas={rs.fuera.map((e) => ({ t: nombre.get(e.user_id) ?? "—", s: `${e.s.tipos_clase?.nombre ?? "Clase"} · ${fecha(e.s.empieza_en)}`, href: ficha(e.user_id) }))} />
            <Ventana titulo="Esperando ahora" valor={String(rs.conEspera.reduce((x, s) => x + s.lista_espera.length, 0))} pie={`en ${rs.conEspera.length} clases`} lineas={rs.conEspera.flatMap((s) => s.lista_espera.map((w) => ({ t: nombre.get(w.user_id) ?? "—", s: `${s.tipos_clase?.nombre ?? "Clase"} · ${fecha(s.empieza_en)}`, href: ficha(w.user_id) })))} />
          </div>
        </Tarjeta>
        <Tarjeta titulo="Pruebas gratis" sub="Captación presencial">
          <div className="stats">
            <Ventana titulo="Vinieron a probar" valor={String(rs.pruebasPersonas.length)} pie="en el periodo" lineas={rs.pruebasPersonas.map((u) => ({ t: nombre.get(u) ?? "—", s: rs.pagaronDespues.includes(u) ? "Pagó después" : "Aún no ha pagado", href: ficha(u) }))} />
            <Ventana titulo="Conversión" valor={Pct(rs.pagaronDespues.length, rs.pruebasPersonas.length)} pie={`${rs.pagaronDespues.length} de ${rs.pruebasPersonas.length} pagaron después`} lineas={rs.pagaronDespues.map((u) => ({ t: nombre.get(u) ?? "—", href: ficha(u) }))} />
          </div>
        </Tarjeta>
      </div>
      <div className="inf-dos">
        <Tarjeta titulo="Cancelaciones tardías y no presentados" sub="Quién más plazas deja vacías sin tiempo de rellenarlas">
          <div className="rank">
            {rs.rankingFaltas.slice(0, 6).map((x, i) => <Link key={x.u} href={ficha(x.u)} className="fila"><i>{i + 1}</i><span><b>{nombre.get(x.u) ?? "—"}</b><small>{x.falta ? `${x.falta} no se presentó` : ""}{x.falta && x.tarde ? " · " : ""}{x.tarde ? `${x.tarde} canceló tarde` : ""}</small></span><b style={{ color: COLOR_RIESGO }}>{x.total} {x.total === 1 ? "vez" : "veces"}</b></Link>)}
            {!rs.rankingFaltas.length && <small className="gris">Nadie en este periodo</small>}
          </div>
        </Tarjeta>
        <Tarjeta id="quedauna" titulo="Les queda 1 clase" sub="El mejor momento para renovar: antes de que se queden sin bono">
          <div className="rank">
            {rs.quedaUna.map((b) => {
              const nom = nombre.get(b.user_id) ?? "";
              const wa = whatsapp(d.cli.get(b.user_id)?.telefono, msgRenov(nom));
              return <div className="fila" key={b.id}><Link href={ficha(b.user_id)}><b>{nom}</b><small>{b.tipos_bono?.nombre}{b.caduca_en ? ` · caduca el ${fecha(b.caduca_en)}` : ""}</small></Link>{wa ? <a className="b s" href={wa} target="_blank" rel="noreferrer">Recordar renovación</a> : <small className="gris">Sin teléfono</small>}</div>;
            })}
            {!rs.quedaUna.length && <small className="gris">Nadie con una sola clase</small>}
          </div>
          {rs.caducan7.length > 0 && <p className="sub">{rs.caducan7.length} bonos caducan en los próximos 7 días</p>}
        </Tarjeta>
      </div>
    </>
  );
}

// ───────── Entrenamientos ─────────
function Entreno({ d }: { d: Datos }) {
  const { entreno: en, nombre, ficha, cli } = d;
  const hechosPor = en.personas ? en.hechos.length / en.personas / en.semanas : 0;
  const rel = (iso: string) => { const m = Math.round((Date.parse(d.ahora) - Date.parse(iso)) / 60000); return m < 60 ? `hace ${Math.max(1, m)} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : m < 2880 ? "ayer" : `hace ${Math.round(m / 1440)} días`; };
  const recientes = en.periodo.slice(0, 8);
  const cmp = Cmp(en.periodo.length, en.prev);
  return (
    <>
      <Tarjeta titulo="Online: rutinas completadas" sub="Adherencia de los clientes online en el periodo">
        <div className="stats">
          <Ventana titulo="Completadas" valor={Pct(en.hechos.length, en.periodo.length)} pie={`${en.hechos.length} de ${en.periodo.length} rutinas`} lineas={en.periodo.map((e) => ({ t: nombre.get(e.user_id) ?? "—", s: `${e.nombre_rutina ?? "Rutina"}${e.nombre_sesion ? ` · ${e.nombre_sesion}` : ""} · ${fecha(e.creado_en)}`, d: e.estado === "terminado" ? "Terminada" : "Sin terminar", href: ficha(e.user_id) }))} />
          <Ventana titulo="Por cliente" valor={hechosPor.toFixed(1).replace(".", ",")} pie="rutinas/semana" lineas={en.ids.map((u) => ({ t: nombre.get(u) ?? "—", d: `${en.hechos.filter((e) => e.user_id === u).length} rutinas`, href: ficha(u) }))} />
          <Ventana titulo="Personas que entrenaron" valor={String(en.personas)} pie={cmp.pie} tono={cmp.tono} lineas={en.ids.map((u) => ({ t: nombre.get(u) ?? "—", href: ficha(u) }))} />
        </div>
      </Tarjeta>
      <div className="inf-dos">
        <Tarjeta id="sinentrenar" titulo="Sin entrenar en 7 días" sub="Escríbeles antes de que se enfríen">
          <div className="rank">
            {en.sinEntrenar.map((c) => {
              const wa = whatsapp(c.telefono, `Hola ${primerNombre(c.nombreCompleto)}, ¿cómo vas con los entrenos? Hace unos días que no te veo por CalisCoach. Si necesitas que ajustemos algo, dime y lo vemos. 💪`);
              return <div className="fila" key={c.id}><Link href={ficha(c.id)}><b>{c.nombreCompleto}</b><small>{c.plan}</small></Link>{wa ? <a className="b s" href={wa} target="_blank" rel="noreferrer">WhatsApp</a> : <small className="gris">Sin teléfono</small>}</div>;
            })}
            {!en.sinEntrenar.length && <small className="gris">Todos/as han entrenado esta semana</small>}
          </div>
        </Tarjeta>
        <Tarjeta titulo="Personas más constantes" sub="Clases presenciales a las que han venido y rutinas online completadas">
          <div className="rank">
            {en.constantes.map((x, i) => <Link key={x.u} href={ficha(x.u)} className="fila"><i>{i + 1}</i><span><b>{nombre.get(x.u) ?? "—"}</b></span><b>{x.n} {x.tipo}</b></Link>)}
            {!en.constantes.length && <small className="gris">Sin actividad en este periodo</small>}
          </div>
        </Tarjeta>
      </div>
      <Tarjeta titulo="Actividad reciente" sub="Lo último que han hecho tus alumnos/as">
        <div className="rank">
          {recientes.map((e) => (
            <Link key={e.id} href={ficha(e.user_id)} className="fila"><span><b>{nombre.get(e.user_id) ?? cli.get(e.user_id)?.nombreCompleto ?? "—"}</b> {e.estado === "terminado" ? "completó" : "empezó"} «{e.nombre_rutina ?? "Rutina"}{e.nombre_sesion ? ` · ${e.nombre_sesion}` : ""}»{e.estado === "terminado" && e.resumen?.esfuerzo ? ` · esfuerzo ${e.resumen.esfuerzo}/10` : e.estado !== "terminado" ? " y no la terminó" : ""}</span><small>{rel(e.creado_en)}</small></Link>
          ))}
          {!recientes.length && <small className="gris">Sin actividad en este periodo</small>}
        </div>
      </Tarjeta>
    </>
  );
}

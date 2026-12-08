import { Figtree } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { requireAdmin } from "@/lib/admin";
import { claveDia, fechaCorta } from "@/lib/fechas";
import { nombresFormas } from "@/lib/formasPago";
import { cumpleanos, informeAtletas, ingresosPorMesYServicio, todosCumpleanos } from "@/lib/informes";
import { PERIODOS, rangoDe, type Periodo } from "@/lib/periodos";
import { calcularConversion } from "@/lib/informesLeads";
import { leerDatosLeads } from "@/lib/informesLeadsDatos";
import { duenoDeLeads } from "../leads/datos";
import { calcularRetencion } from "@/lib/informesRetencion";
import { leerDatosRetencion } from "@/lib/informesRetencionDatos";
import { leerFiltroServicios, SERVICIOS_INFORME, textoFiltroServicios, type Servicio } from "@/lib/serviciosFiltro";
import b from "../../inicio/bento.module.css";
import { obtenerSeriesBento, type SeriesBento } from "../../inicio/accionesBento";
import IconoBento, { type NombreIconoBento } from "../../inicio/IconoBento";
import styles from "../admin.module.css";
import i from "./bentoInformes.module.css";
import CumpleanosCalendario from "./CumpleanosCalendario";
import DescargarDatos from "./DescargarDatos";
import ConversionInforme from "./ConversionInforme";
import FiltrosInforme from "./FiltrosInforme";
import RetencionInforme from "./RetencionInforme";
import EntrenadoresInforme from "./EntrenadoresInforme";
import { datosEntrenadores } from "@/lib/liquidacion";
import { Delta, Eti, FilasBarra, frenteAlMes, eur, iniciales, ListaPersonas, mesTxt, personas, TarjetaLista } from "./ayudas";
import { Aro, TarjetaGrafica, TarjetaKpi, type SerieKpi } from "./piezas";
import SelectorPeriodo from "./SelectorPeriodo";
import Segmentado from "./Segmentado";

// Letra elegida para el estilo de la app (solo en esta pantalla por ahora).
const figtree = Figtree({ subsets: ["latin"], weight: ["400", "500", "600", "700"] });

export const metadata = { title: "Informes · Administración" };

type Informe = {
  personas: { total: number; alumnas: number; invitadas: number; activas: number };
  por_servicio: { grupal: number; individual: number; online: number; sin_servicio: number };
  por_sexo: { mujer: number; hombre: number; otro: number; sin_dato: number };
  por_edad: Record<string, number>;
  altas_mensuales: { mes: string; altas: number }[];
  tarifas: { nombre: string; servicio: string; contratadas: number; ingresos: number }[];
  ingresos: {
    total_periodo: number;
    total_periodo_anterior: number;
    total_mismo_periodo_ano_anterior: number;
    descuentos_periodo: number;
    pendiente_cobro: number;
    pagos_periodo: number;
    por_metodo: { metodo: string; total: number }[];
    por_servicio: { servicio: string; total: number }[];
    mensual: { mes: string; total: number; ano_anterior: number }[];
    anual: { este_ano: number; ano_anterior: number };
  };
  conversion: { pruebas: number; convertidas: number };
};

type Pestana = "ingresos" | "conversion" | "retencion" | "entrenadores";
type Vista = "atletas" | "pagos" | "cumpleanos";

const PESTANAS: { id: Pestana; texto: string; ico: NombreIconoBento; pronto?: boolean }[] = [
  { id: "ingresos", texto: "Ingresos y Márgenes", ico: "columnas" },
  { id: "conversion", texto: "Conversión (Leads a Clientes)", ico: "diana" },
  { id: "retencion", texto: "Retención y Asistencia", ico: "corazon" },
  { id: "entrenadores", texto: "Entrenadores", ico: "grupo" },
];
const VISTAS: { id: Vista; texto: string; ico: NombreIconoBento }[] = [
  { id: "atletas", texto: "Atletas", ico: "grupo" },
  { id: "pagos", texto: "Pagos", ico: "euro" },
  { id: "cumpleanos", texto: "Cumpleaños", ico: "regalo" },
];
const SERVICIO_TXT: Record<string, string> = { grupal: "Clases grupales", individual: "Individual", online: "Online", otros: "Otros" };
const EDADES: [string, string][] = [
  ["menos_18", "Menos de 18"],
  ["de_18_a_25", "18 a 25"],
  ["de_26_a_35", "26 a 35"],
  ["de_36_a_45", "36 a 45"],
  ["de_46_a_55", "46 a 55"],
  ["mas_55", "Más de 55"],
  ["sin_dato", "Sin fecha de nacimiento"],
];
export default async function Informes({
  searchParams,
}: {
  searchParams: Promise<{ pestana?: string; vista?: string; periodo?: string; desde?: string; hasta?: string; modo?: string; servicios?: string }>;
}) {
  const { pestana: pe, vista: v, periodo: p, desde: d, hasta: h, modo: m, servicios: sv } = await searchParams;
  const { supabase, user } = await requireAdmin("informes");
  const METODOS = await nombresFormas();

  // Servicios que ofrece: los de sus tarifas activas. El filtro solo deja elegir entre esos.
  const { data: tarifasActivas } = await supabase.from("tipos_bono").select("servicio").eq("activo", true);
  const ofrecidosIds = SERVICIOS_INFORME.map((s) => s.id).filter((id) => (tarifasActivas ?? []).some((t) => t.servicio === id));
  const ofrecidos = SERVICIOS_INFORME.filter((s) => ofrecidosIds.includes(s.id));
  const filtro = leerFiltroServicios(sv, ofrecidosIds);
  const elegidos: Servicio[] = filtro ?? ofrecidosIds;
  const verServicio = (s: Servicio) => filtro === null || filtro.includes(s);
  const parametroServicios = textoFiltroServicios(filtro);

  const pestana: Pestana = pe === "conversion" || pe === "retencion" || pe === "entrenadores" ? pe : "ingresos";
  const vista: Vista = v === "pagos" || v === "cumpleanos" ? v : "atletas";
  const periodo: Periodo = PERIODOS.some((x) => x.id === p) ? (p as Periodo) : "mes";
  const hoy = claveDia(new Date().toISOString());
  const rango = rangoDe(periodo, hoy, d, h);
  const sufijo = `${fechaCorta(`${rango.desde}T12:00:00Z`)} – ${fechaCorta(`${rango.hasta}T12:00:00Z`)}`;

  const modoCumples: "calendario" | "lista" = m === "lista" ? "lista" : "calendario";
  const enIngresos = pestana === "ingresos";
  const verCalendario = enIngresos && vista === "cumpleanos" && modoCumples === "calendario";
  const necesitaStats = enIngresos && vista !== "cumpleanos";
  const enConversion = pestana === "conversion";
  const enRetencion = pestana === "retencion";
  const enEntrenadores = pestana === "entrenadores";

  const [{ data }, atletas, meses, cumples, todosCumples, series, conv, ret, ent] = await Promise.all([
    // El filtro solo se manda a la base de datos cuando hay uno elegido: así sin filtro funciona igual que siempre.
    necesitaStats || enConversion
      ? supabase.rpc("estadisticas", filtro === null ? { p_desde: rango.desde, p_hasta: rango.hasta } : { p_desde: rango.desde, p_hasta: rango.hasta, p_servicios: filtro })
      : Promise.resolve({ data: null }),
    necesitaStats ? informeAtletas(rango, filtro) : Promise.resolve(null),
    necesitaStats && vista === "pagos" ? ingresosPorMesYServicio(rango.hasta, filtro) : Promise.resolve(null),
    enIngresos && vista === "cumpleanos" && modoCumples === "lista" ? cumpleanos(rango, filtro) : Promise.resolve(null),
    verCalendario ? todosCumpleanos(filtro) : Promise.resolve(null),
    // Las gráficas mes a mes de las tarjetas no se filtran por servicio: con filtro no se muestran.
    (necesitaStats || enRetencion) && filtro === null ? obtenerSeriesBento().catch((): SeriesBento | null => null) : Promise.resolve(null),
    enConversion ? duenoDeLeads().then(leerDatosLeads).then((d) => calcularConversion(d, rango, hoy, filtro)).catch(() => null) : Promise.resolve(null),
    enRetencion ? leerDatosRetencion().then((d) => calcularRetencion(d, rango, hoy, filtro)).catch(() => null) : Promise.resolve(null),
    enEntrenadores ? datosEntrenadores(rango.desde, rango.hasta).catch(() => null) : Promise.resolve(null),
  ]);
  const inf = data as Informe | null;

  const enlace = (cambios: { pestana?: Pestana; vista?: Vista; modo?: string } = {}) => {
    const q = new URLSearchParams();
    q.set("pestana", cambios.pestana ?? pestana);
    q.set("vista", cambios.vista ?? vista);
    if (cambios.modo ?? (vista === "cumpleanos" ? modoCumples : "")) q.set("modo", cambios.modo ?? modoCumples);
    q.set("periodo", periodo);
    if (periodo === "personalizado") {
      q.set("desde", rango.desde);
      q.set("hasta", rango.hasta);
    }
    return `/admin/informes?${q.toString()}${parametroServicios}`;
  };

  const kpiSerie = (s: { d: number[]; p?: number[] } | undefined): SerieKpi | undefined => (series && s ? { meses: series.meses, d: s.d, p: s.p } : undefined);
  const filtros = ofrecidos.length > 1 ? <FiltrosInforme ofrecidos={ofrecidos} elegidos={elegidos} /> : null;

  const selectorCumples = (
    <Segmentado
      etiqueta="Cómo ver los cumpleaños"
      activo={modoCumples}
      opciones={[
        { id: "calendario", texto: "Calendario", icono: "cal", href: enlace({ modo: "calendario" }) },
        { id: "lista", texto: "Lista", icono: "lista", href: enlace({ modo: "lista" }) },
      ]}
    />
  );


  return (
    <main className={`${styles.pagina} ${figtree.className}`}>


      <div className={`${b.raiz} ${i.estilo}`}>
        <header className={b.titulo}>
          <div className="tx" style={{ flex: 1, minWidth: 220 }}>
            <h1 className={i.tituloMovil}>Informes</h1>
            <small>Periodo mostrado</small>
            <p>{sufijo}</p>
          </div>
          <DescargarDatos />
        </header>

        <nav className={i.tabs} aria-label="Informes">
          {PESTANAS.map((t) => (
            <Link key={t.id} href={enlace({ pestana: t.id })} className={i.tab} aria-current={t.id === pestana ? "page" : undefined}>
              <IconoBento n={t.ico} s={16} />
              {t.texto}
            </Link>
          ))}
        </nav>

        {enConversion && (
          <>
            <div className={i.controles}>
              <span />
              <div className={i.derecha}>
                {filtros}
                <SelectorPeriodo periodo={periodo} desde={rango.desde} hasta={rango.hasta} />
              </div>
            </div>
            {filtro !== null && filtro.length === 0 && <p className={i.lineaGris}>No hay ningún servicio marcado. Marca alguno en Filtros para ver datos.</p>}
            {conv ? (
              <ConversionInforme c={conv} prueba={inf?.conversion ?? null} filtrado={filtro !== null} />
            ) : (
              <p className={i.error}>No se han podido calcular los datos de conversión.</p>
            )}
          </>
        )}

        {enRetencion && (
          <>
            <div className={i.controles}>
              <span />
              <div className={i.derecha}>
                {filtros}
                <SelectorPeriodo periodo={periodo} desde={rango.desde} hasta={rango.hasta} />
              </div>
            </div>
            {filtro !== null && filtro.length === 0 && <p className={i.lineaGris}>No hay ningún servicio marcado. Marca alguno en Filtros para ver datos.</p>}
            {ret ? (
              <RetencionInforme r={ret} serieRet={series ? { meses: series.meses, d: series.retencion.d, p: series.retencion.p } : undefined} filtrado={filtro !== null} />
            ) : (
              <p className={i.error}>No se han podido calcular los datos de retención y asistencia.</p>
            )}
          </>
        )}

        {enEntrenadores && (
          <>
            <div className={i.controles}>
              <span />
              <div className={i.derecha}>
                <SelectorPeriodo periodo={periodo} desde={rango.desde} hasta={rango.hasta} />
              </div>
            </div>
            {ent ? <EntrenadoresInforme datos={ent} /> : <p className={i.error}>No se han podido calcular los datos de los entrenadores.</p>}
          </>
        )}

        {enIngresos && (
          <>
            <div className={i.controles}>
              <Segmentado etiqueta="Qué informe ver" acento activo={vista} opciones={VISTAS.map((x) => ({ id: x.id, texto: x.texto, icono: x.ico, href: enlace({ vista: x.id }) }))} />
              {!verCalendario && (
                <div className={i.derecha}>
                  {filtros}
                  <SelectorPeriodo periodo={periodo} desde={rango.desde} hasta={rango.hasta} />
                </div>
              )}
              {verCalendario && filtros && <div className={i.derecha}>{filtros}</div>}
            </div>

            {filtro !== null && filtro.length === 0 && <p className={i.lineaGris}>No hay ningún servicio marcado. Marca alguno en Filtros para ver datos.</p>}
            {necesitaStats && (!inf || !atletas) && (
              <p className={i.error}>
                {filtro !== null
                  ? "No se han podido calcular los informes con ese filtro. Si es la primera vez que lo usas, falta actualizar la base de datos (migración 135)."
                  : "No se han podido calcular los informes."}
              </p>
            )}

            {vista === "atletas" && inf && atletas && (
              <div className={b.bento}>
                <TarjetaKpi
                  titulo="Activas"
                  icono="grupo"
                  valor={inf.personas.activas}
                  formato="ent"
                  exp={`«Activa» = con un bono o plan en vigor, o que ha venido a clase o entrenado en los últimos 30 días. Hay ${inf.personas.alumnas} alumnos/as${filtro === null ? ` y ${inf.personas.invitadas} invitados/as` : ""}.`}
                  notas={<span className={b.peq}>{inf.personas.alumnas} alumnos/as{filtro === null ? ` · ${inf.personas.invitadas} invitados/as` : ""}</span>}
                />
                <TarjetaKpi
                  titulo="Nuevas en el periodo"
                  icono="altas"
                  valor={atletas.nuevos.length}
                  formato="ent"
                  serie={kpiSerie(series?.altas)}
                  exp="Personas cuyo primer bono es de este periodo."
                  notas={
                    <>
                      <span className={b.peq}>{atletas.pruebas} han probado una clase</span>
                      {frenteAlMes(series?.altas)}
                    </>
                  }
                />
                <TarjetaKpi
                  titulo="Perdidas"
                  icono="perdidas"
                  valor={atletas.perdidas.length}
                  formato="ent"
                  serie={kpiSerie(series?.perdidas)}
                  exp="«Perdida» = se le acabó o caducó el bono y han pasado más de 7 días sin que contrate nada. No renovaron su bono."
                  notas={
                    <>
                      <span className={b.peq}>No renovaron su bono</span>
                      {frenteAlMes(series?.perdidas, false)}
                    </>
                  }
                />
                <TarjetaKpi
                  titulo="Retención"
                  icono="corazon"
                  valor={atletas.retencion ? Math.round((atletas.retencion.siguen / atletas.retencion.base) * 100) : 0}
                  textoValor={atletas.retencion ? undefined : "—"}
                  formato="pct"
                  serie={kpiSerie(series?.retencion)}
                  exp="De las personas que tenían un bono en vigor al empezar el periodo, cuántas lo siguen teniendo al final."
                  notas={
                    <>
                      <span className={b.peq}>{atletas.retencion ? `${atletas.retencion.siguen} de ${atletas.retencion.base} siguen` : "Sin alumnos/as al empezar el periodo"}</span>
                      {frenteAlMes(series?.retencion)}
                    </>
                  }
                />
                <TarjetaKpi
                  titulo="Ausencias"
                  icono="ausencias"
                  valor={atletas.totalAusencias}
                  formato="ent"
                  exp="Veces que alguien reservó una clase y no se presentó."
                  notas={<span className={b.peq}>No se presentaron a su clase</span>}
                />
                <section className={b.t} style={{ gridColumn: "span 3" }}>
                  <Eti ico="doc">Lista de atletas</Eti>
                  <p className={i.parrafo}>Descarga una fila por persona en Excel: DNI, nombre, apellidos, correo, teléfono, cumpleaños, fecha de alta, tarifa actual, descuentos, dinero gastado, pagado hasta, sexo, días sin entrenar y días desde el alta.</p>
                  <div style={{ marginTop: "auto" }}>
                    <a className={i.btnNegro} href="/admin/exportar/atletas" download>
                      Descargar la lista de atletas (Excel)
                    </a>
                  </div>
                </section>

                <section className={`${b.t} ${b.s2}`}>
                  <Eti ico="grupo">Alumnos/as por tipo de servicio</Eti>
                  <p className={b.peq}>Un/a alumno/a con varios servicios cuenta en cada uno.</p>
                  <Aro
                    centro={String(
                      (verServicio("grupal") ? inf.por_servicio.grupal : 0) + (verServicio("individual") ? inf.por_servicio.individual : 0) + (verServicio("online") ? inf.por_servicio.online : 0),
                    )}
                    sub="servicios"
                    items={[
                      ...(verServicio("grupal") ? [{ n: "Clases grupales", v: inf.por_servicio.grupal }] : []),
                      ...(verServicio("individual") ? [{ n: "Individuales", v: inf.por_servicio.individual }] : []),
                      ...(verServicio("online") ? [{ n: "Online", v: inf.por_servicio.online }] : []),
                      ...(filtro === null ? [{ n: "Sin servicio asignado", v: inf.por_servicio.sin_servicio }] : []),
                    ]}
                  />
                </section>
                <section className={`${b.t} ${b.s2}`}>
                  <Eti ico="grupo">Alumnos/as por sexo</Eti>
                  <Aro
                    centro={String(inf.por_sexo.mujer + inf.por_sexo.hombre + inf.por_sexo.otro + inf.por_sexo.sin_dato)}
                    sub="personas"
                    items={[
                      { n: "Mujeres", v: inf.por_sexo.mujer },
                      { n: "Hombres", v: inf.por_sexo.hombre },
                      { n: "Otro", v: inf.por_sexo.otro },
                      { n: "Sin indicar", v: inf.por_sexo.sin_dato },
                    ]}
                  />
                </section>

                <section className={`${b.t} ${b.s2}`}>
                  <Eti ico="grupo">Alumnos/as por edad</Eti>
                  <FilasBarra filas={EDADES.map(([k, texto]) => ({ texto, valor: inf.por_edad[k] ?? 0 }))} />
                </section>
                <TarjetaGrafica
                  titulo="Nuevos alumnos/as por mes"
                  icono="altas"
                  ancho="s2"
                  formato="ent"
                  meses={inf.altas_mensuales.map((x) => mesTxt(x.mes))}
                  series={[{ n: "Nuevos alumnos/as", d: inf.altas_mensuales.map((x) => x.altas), c: "var(--acento)" }]}
                />

                <section className={`${b.t} ${b.s2}`}>
                  <Eti ico="diana">Ocupación de cada clase</Eti>
                  <p className={b.peq}>Porcentaje medio de plazas ocupadas en las clases del periodo que ya han pasado.</p>
                  {atletas.ocupacion.length === 0 ? <p className={i.vacio}>Sin clases en este periodo.</p> : <FilasBarra formato={(n) => `${n} %`} filas={atletas.ocupacion.map((f) => ({ texto: f.texto, valor: f.valor }))} />}
                </section>
                <section className={`${b.t} ${b.s2}`}>
                  <Eti ico="tarjeta">Tarifas más contratadas</Eti>
                  {inf.tarifas.length === 0 ? (
                    <p className={i.vacio}>Todavía no hay datos.</p>
                  ) : (
                    <FilasBarra formato={(n) => `${n} ${n === 1 ? "vez" : "veces"}`} filas={inf.tarifas.map((t) => ({ texto: t.nombre, valor: t.contratadas }))} />
                  )}
                </section>

                <TarjetaLista titulo="Nuevas en el periodo" ico="altas" n={atletas.nuevos.length} ancho="s2">
                  <ListaPersonas filas={personas(atletas.nuevos)} vacio="Nadie ha empezado en este periodo." />
                </TarjetaLista>
                <TarjetaLista titulo="Perdidas" ico="perdidas" n={atletas.perdidas.length} ancho="s2">
                  <ListaPersonas filas={personas(atletas.perdidas)} vacio="Nadie ha dejado de renovar en este periodo." />
                </TarjetaLista>
                <TarjetaLista titulo="Ausencias" ico="ausencias" n={atletas.totalAusencias} ancho="s4">
                  <ListaPersonas
                    filas={atletas.ausencias.map((a) => ({ id: a.id, nombre: a.nombre, detalle: "No se presentó a su clase", pill: `${a.veces} ${a.veces === 1 ? "vez" : "veces"}`, urgente: a.veces >= 3 }))}
                    vacio="Nadie ha faltado sin avisar en este periodo."
                  />
                </TarjetaLista>
              </div>
            )}

            {vista === "pagos" && inf && atletas && meses && (
              <div className={b.bento}>
                <TarjetaKpi
                  titulo="Cobrado en el periodo"
                  icono="euro"
                  valor={inf.ingresos.total_periodo / 100}
                  formato="eur"
                  serie={kpiSerie(series?.cobrado)}
                  exp={`El dinero que ha entrado en el periodo por los pagos de tus alumnos/as (${inf.ingresos.pagos_periodo} pagos).`}
                  notas={
                    <>
                      <span className={b.peq}>{inf.ingresos.pagos_periodo} pagos</span>
                      <Delta actual={inf.ingresos.total_periodo} antes={inf.ingresos.total_periodo_anterior} etiqueta="vs periodo anterior" />
                      <Delta actual={inf.ingresos.total_periodo} antes={inf.ingresos.total_mismo_periodo_ano_anterior} etiqueta="vs el año pasado" />
                    </>
                  }
                />
                <TarjetaKpi
                  titulo="Pendiente de cobro"
                  icono="reloj"
                  valor={inf.ingresos.pendiente_cobro / 100}
                  formato="eur"
                  exp={`Dinero que te deben todavía. Descuentos concedidos en el periodo: ${eur(inf.ingresos.descuentos_periodo)}. Cuanto menos pendiente, mejor.`}
                  notas={<span className={b.peq}>Descuentos concedidos: {eur(inf.ingresos.descuentos_periodo)}</span>}
                />
                <TarjetaKpi
                  titulo="Este año"
                  icono="cal"
                  valor={inf.ingresos.anual.este_ano / 100}
                  formato="eur"
                  exp={`Todo lo cobrado desde el 1 de enero. Se compara con el año pasado completo (${eur(inf.ingresos.anual.ano_anterior)}).`}
                  notas={<Delta actual={inf.ingresos.anual.este_ano} antes={inf.ingresos.anual.ano_anterior} etiqueta="vs el año pasado (completo)" />}
                />
                <TarjetaKpi
                  titulo="Pago medio"
                  icono="receipt"
                  valor={inf.ingresos.pagos_periodo > 0 ? Math.round(inf.ingresos.total_periodo / inf.ingresos.pagos_periodo) / 100 : 0}
                  formato="eur"
                  serie={kpiSerie(series?.medio)}
                  exp="Lo que paga de media cada persona cada vez que paga: el dinero cobrado dividido entre el número de pagos."
                  notas={
                    <>
                      <span className={b.peq}>Importe medio de cada pago cobrado</span>
                      {frenteAlMes(series?.medio)}
                    </>
                  }
                />

                <TarjetaGrafica
                  titulo="Ingresos mes a mes"
                  icono="euro"
                  formato="eur"
                  meses={inf.ingresos.mensual.map((x) => mesTxt(x.mes))}
                  leyenda={[
                    { n: "Últimos 12 meses", c: "var(--acento)" },
                    { n: "Mismo mes del año anterior", c: "var(--sec)" },
                  ]}
                  series={[
                    { n: "Últimos 12 meses", d: inf.ingresos.mensual.map((x) => x.total / 100), c: "var(--acento)" },
                    { n: "Mismo mes del año anterior", d: inf.ingresos.mensual.map((x) => x.ano_anterior / 100), c: "var(--sec)", dash: true },
                  ]}
                />

                <section className={`${b.t} ${b.s2}`}>
                  <Eti ico="grupo">Por tipo de servicio</Eti>
                  {inf.ingresos.por_servicio.length === 0 ? (
                    <p className={i.vacio}>No hay cobros en este periodo.</p>
                  ) : (
                    <Aro formato="eur" centro={eur(inf.ingresos.total_periodo)} sub="cobrado" items={inf.ingresos.por_servicio.map((x) => ({ n: SERVICIO_TXT[x.servicio] ?? x.servicio, v: x.total / 100 }))} />
                  )}
                </section>
                <section className={`${b.t} ${b.s2}`}>
                  <Eti ico="tarjeta">Por método de pago</Eti>
                  {inf.ingresos.por_metodo.length === 0 ? (
                    <p className={i.vacio}>No hay cobros en este periodo.</p>
                  ) : (
                    <FilasBarra formato={(n) => eur(n * 100)} filas={inf.ingresos.por_metodo.map((x) => ({ texto: METODOS[x.metodo] ?? x.metodo, valor: x.total / 100 }))} />
                  )}
                </section>

                <TarjetaGraficaServicios
                  meses={meses}
                  verServicio={verServicio}
                  sinFiltro={filtro === null}
                  pie={
                    <details className={i.det}>
                          <summary>
                            Ver la tabla con los importes de cada mes <IconoBento n="abajo" s={16} />
                          </summary>
                          <div className={i.tablaCaja}>
                            <table className={i.tabla}>
                              <thead>
                                <tr>
                                  <th>Mes</th>
                                  {verServicio("grupal") && <th>Grupales</th>}
                                  {verServicio("individual") && <th>Individuales</th>}
                                  {verServicio("online") && <th>Online</th>}
                                  {filtro === null && <th>Otros</th>}
                                  <th>Total</th>
                                </tr>
                              </thead>
                              <tbody>
                                {[...meses].reverse().map((x) => (
                                  <tr key={x.mes}>
                                    <td>{mesTxt(x.mes)}</td>
                                    {verServicio("grupal") && <td>{eur(x.grupal)}</td>}
                                    {verServicio("individual") && <td>{eur(x.individual)}</td>}
                                    {verServicio("online") && <td>{eur(x.online)}</td>}
                                    {filtro === null && <td>{eur(x.otros)}</td>}
                                    <td>
                                      <strong>{eur(x.total)}</strong>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </details>
                  }
                />
              </div>
            )}

            {verCalendario && todosCumples && (
              <div className={b.bento}>
                <CumpleanosCalendario personas={todosCumples} hoy={hoy} selector={selectorCumples} />
              </div>
            )}
            {enIngresos && vista === "cumpleanos" && modoCumples === "lista" && cumples && (
              <div className={b.bento}>
                <section className={`${b.t} ${b.s4}`}>
                  <div className={b.cabG}>
                    <Eti ico="regalo" n={cumples.length}>
                      Cumpleaños del periodo
                    </Eti>
                    {selectorCumples}
                  </div>
                  {cumples.length === 0 ? (
                    <p className={i.vacio}>No hay cumpleaños en este periodo.</p>
                  ) : (
                    <div className={`${i.lista} ${i.dosCol}`}>
                      {cumples.map((c, n) => (
                        <Link key={`${c.id}-${n}`} href={`/admin/usuarios/${c.id}`} className={i.fila}>
                          <span className={b.circ} style={{ width: 38, height: 38, fontSize: 14 }}>
                            {iniciales(c.nombre)}
                          </span>
                          <span className="tx" style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
                            <b style={{ fontWeight: 600 }}>{c.nombre}</b>
                            <small>
                              {fechaCorta(`${c.fecha}T12:00:00Z`)} · cumple {c.edad}
                            </small>
                          </span>
                          {c.fecha === hoy && (
                            <span className={b.dias} style={{ color: "var(--acento)", borderColor: "var(--acento)" }}>
                              Hoy
                            </span>
                          )}
                        </Link>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}

// Gráfica de importes por mes con una serie por servicio (solo los servicios que se están viendo).
function TarjetaGraficaServicios({ meses, verServicio, sinFiltro, pie }: { meses: { mes: string; grupal: number; individual: number; online: number; otros: number }[]; verServicio: (s: Servicio) => boolean; sinFiltro: boolean; pie: ReactNode }) {
  const defs: { clave: "grupal" | "individual" | "online" | "otros"; n: string; c: string; ver: boolean }[] = [
    { clave: "grupal", n: "Grupales", c: "var(--acento)", ver: verServicio("grupal") },
    { clave: "individual", n: "Individuales", c: "var(--c2)", ver: verServicio("individual") },
    { clave: "online", n: "Online", c: "var(--c3)", ver: verServicio("online") },
    { clave: "otros", n: "Otros", c: "var(--sec)", ver: sinFiltro },
  ];
  const activas = defs.filter((x) => x.ver);
  return (
    <TarjetaGrafica
      titulo="Por mes y tipo de servicio"
      icono="columnas"
      formato="eur"
      ancho="s4"
      pie={pie}
      meses={meses.map((x) => mesTxt(x.mes))}
      leyenda={activas.map((x) => ({ n: x.n, c: x.c }))}
      series={activas.map((x) => ({ n: x.n, d: meses.map((m) => m[x.clave] / 100), c: x.c }))}
    />
  );
}

import type { ReactNode } from "react";
import b from "../../inicio/bento.module.css";
import type { Retencion } from "@/lib/informesRetencion";
import { Delta, Eti, FilasBarra, ListaPersonas, mesTxt, num, Pendiente, TarjetaLista } from "./ayudas";
import i from "./bentoInformes.module.css";
import { Mosaico, TarjetaGrafica, TarjetaKpi, type SerieKpi } from "./piezas";

// Pestaña «Retención y Asistencia»: cuánto se quedan, cómo asisten y quién está en riesgo de irse. Todo sale de bonos, reservas y entrenos.

// Casilla de color: cuanto más alto el porcentaje, más azul.
function Celda({ v }: { v: number | null }) {
  if (v === null) return <span className={`${i.celda} ${i.vac}`}>—</span>;
  const p = Math.max(8, Math.min(95, Math.round(((v - 40) / 60) * 100)));
  return (
    <span className={i.celda} style={{ background: `color-mix(in srgb, var(--acento) ${p}%, var(--suave))`, color: p > 55 ? "var(--sobre-acento)" : "var(--carbon)" }}>
      {v} %
    </span>
  );
}

const pct = (n: number) => `${n} %`;

export default function RetencionInforme({ r, serieRet, filtrado }: { r: Retencion; serieRet?: { meses: string[]; d: number[]; p?: number[] }; filtrado: boolean }): ReactNode {
  const mesesTxt = r.meses.map(mesTxt);
  const retPct = r.retencion ? Math.round((r.retencion.siguen / r.retencion.base) * 100) : 0;
  const serieAsis: SerieKpi = { meses: mesesTxt, d: r.serieAsistencia };
  const frenteMes = (d: number[], subeBueno = true) => (d.length >= 2 ? <Delta actual={d[d.length - 1]} antes={d[d.length - 2]} etiqueta="vs mes anterior" subeBueno={subeBueno} /> : null);
  const titulo = (t: string, mostrar: boolean) => (mostrar ? <h2 className={i.secTit}>{t}</h2> : null);
  const seriesMes = [
    ...(serieRet ? [{ n: "Retención", d: serieRet.d, c: "var(--acento)" }] : []),
    ...(r.conClases ? [{ n: "Asistencia", d: r.serieAsistencia, c: "var(--c2)" }] : []),
  ];
  const ambos = r.conClases && r.conOnline;
  const unSoloServicio = r.conOnline && !r.conClases;

  return (
    <div className={b.bento}>
      <TarjetaKpi
        titulo="Retención"
        icono="corazon"
        valor={retPct}
        textoValor={r.retencion ? undefined : "—"}
        formato="pct"
        serie={serieRet ? { meses: serieRet.meses, d: serieRet.d, p: serieRet.p } : undefined}
        exp={`De las personas que tenían ${unSoloServicio ? "un plan" : "bono o plan"} en vigor al empezar el periodo, cuántas lo siguen teniendo al final.`}
        notas={
          <>
            <span className={b.peq}>{r.retencion ? `${r.retencion.siguen} de ${r.retencion.base} siguen` : "Sin alumnos/as al empezar el periodo"}</span>
            {serieRet && frenteMes(serieRet.d)}
          </>
        }
      />
      {r.conClases ? (
        <TarjetaKpi
          titulo="Asistencia"
          icono="grupo"
          valor={r.asistencia.pct ?? 0}
          textoValor={r.asistencia.pct === null ? "—" : undefined}
          formato="pct"
          serie={serieAsis}
          exp="De las reservas de clases ya dadas, a cuántas vino la persona (solo cuentan las que tienen la asistencia marcada)."
          notas={
            <>
              <span className={b.peq}>{r.asistencia.asistieron} vinieron, {r.asistencia.noVinieron} no{r.asistencia.sinMarcar > 0 ? ` · ${r.asistencia.sinMarcar} sin marcar` : ""}</span>
              {frenteMes(r.serieAsistencia)}
            </>
          }
        />
      ) : (
        <TarjetaKpi
          titulo="Entrenos hechos"
          icono="grupo"
          valor={r.online.entrenos}
          formato="ent"
          exp="Entrenos terminados en el periodo por personas con plan online."
          notas={<span className={b.peq}>{r.online.personasEntrenando} personas han entrenado</span>}
        />
      )}
      <TarjetaKpi
        titulo="Renovaciones"
        icono="tarjeta"
        valor={r.renovaciones.pct ?? 0}
        textoValor={r.renovaciones.pct === null ? "—" : undefined}
        formato="pct"
        exp="De los bonos o planes que han terminado en el periodo, cuántos se han renovado antes de 7 días. Pasados 7 días sin contratar nada, la persona cuenta como perdida."
        notas={<span className={b.peq}>{r.renovaciones.renovados} de {r.renovaciones.terminados} renovados en menos de 7 días</span>}
      />
      <TarjetaKpi
        titulo="En riesgo de irse"
        icono="alerta"
        valor={r.riesgoN}
        formato="ent"
        exp={unSoloServicio ? "Personas con plan online en vigor que llevan más de 7 días sin entrenar, o cuyo plan acaba en menos de 7 días y no tienen otro." : "Personas con bono o plan en vigor que llevan más de 14 días sin venir (7 si solo tienen plan online), o cuyo bono acaba en menos de 7 días y no tienen otro."}
        notas={<span className={b.peq}>Sin venir o con el bono a punto de acabar</span>}
      />

      {titulo("Clases presenciales", ambos)}
      {r.conClases && (
        <>
          <section className={`${b.t} ${b.s2}`}>
            <Eti ico="cal">Qué pasa con las reservas</Eti>
            <p className={b.peq}>Cada reserva de las clases ya dadas en el periodo y cómo ha acabado.</p>
            {r.reservas.total === 0 ? (
              <p className={i.vacio}>{filtrado ? "Con este filtro no hay reservas en este periodo." : "No hay reservas de clases ya dadas en este periodo."}</p>
            ) : (
              <Mosaico
                unidad="reservas"
                items={[
                  { n: "Han venido", v: r.reservas.asistieron, exp: "Reservas a las que la persona vino a la clase. Es lo que cuenta como asistencia." },
                  { n: "Cancelaron a tiempo", v: r.reservas.aTiempo, exp: "Reservas canceladas dentro del plazo. La plaza queda libre para otra persona y no se pierde la clase del bono." },
                  { n: "Cancelaron tarde", v: r.reservas.tarde, exp: "Reservas canceladas fuera de plazo. La plaza ya no se puede ocupar y la clase se pierde." },
                  { n: "No se presentaron", v: r.reservas.noVinieron, exp: "Reservas en las que la persona no vino y no avisó. Si se repiten, mira la lista de ausencias de más abajo." },
                ]}
              />
            )}
          </section>
          <section className={`${b.t} ${b.s2}`}>
            <Eti ico="diana">Cuándo se llenan las clases</Eti>
            <p className={b.peq}>Ocupación media de cada clase por día y hora. Cuanto más azul, más llena.</p>
            {r.mapa.dias.length === 0 ? (
              <p className={i.vacio}>Sin clases ya dadas en este periodo.</p>
            ) : (
              <div className={i.mapa} style={{ gridTemplateColumns: `auto repeat(${r.mapa.horas.length}, minmax(0, 1fr))` }}>
                <span />
                {r.mapa.horas.map((h) => (
                  <span key={h} className={i.cab}>
                    {h}
                  </span>
                ))}
                {r.mapa.dias.map((d) => (
                  <div key={d.dia} style={{ display: "contents" }}>
                    <span className={i.dia}>{d.dia}</span>
                    {d.celdas.map((c, k) => (
                      <Celda key={k} v={c} />
                    ))}
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {titulo("Entrenamiento online", ambos)}
      {r.conOnline && (
        <>
          <section className={`${b.t} ${b.s2}`}>
            <Eti ico="lineas">Qué días entrenan más</Eti>
            <p className={b.peq}>Entrenos terminados en el periodo según el día de la semana ({r.online.entrenos} en total).</p>
            {r.online.entrenos === 0 ? <p className={i.vacio}>Nadie ha terminado un entreno en este periodo.</p> : <FilasBarra filas={r.online.diasQueEntrenan} />}
          </section>
          <TarjetaLista titulo="Sin entrenar" ico="reloj" n={r.online.sinEntrenar.length} ancho="s2">
            <p className={b.peq}>Personas con plan online en vigor que llevan más de 7 días sin entrenar.</p>
            <ListaPersonas filas={r.online.sinEntrenar} vacio="Todos han entrenado esta semana." />
          </TarjetaLista>
          <Pendiente ico="lineas" titulo="Adherencia por plan" ancho="s2" texto="Cuando los planes online lleven días de entreno planificados, verás aquí qué parte de cada plan se cumple." />
          <Pendiente ico="doc" titulo="Revisiones sin entregar" ancho="s2" texto="Cuando las personas con plan online envíen una revisión periódica, verás aquí quién se la debe." />
        </>
      )}

      {titulo("Cuánto tiempo se quedan", ambos)}
      <section className={`${b.t} ${b.s4}`}>
        <Eti ico="corazon">Cuánto tiempo se quedan</Eti>
        <p className={b.peq}>Cada fila es el grupo de personas que empezó ese mes. Cada casilla, qué porcentaje sigue contigo pasado ese tiempo.</p>
        <div className={i.tablaCaja}>
          <table className={`${i.tabla} ${i.cohortes}`}>
            <thead>
              <tr>
                <th>Empezaron en</th>
                <th>Personas</th>
                <th>1 mes</th>
                <th>2 meses</th>
                <th>3 meses</th>
                <th>6 meses</th>
              </tr>
            </thead>
            <tbody>
              {r.cohortes.map((c) => (
                <tr key={c.mes}>
                  <td>{mesTxt(c.mes)}</td>
                  <td className={i.n}>{c.personas}</td>
                  {[1, 2, 3, 6].map((k) => (
                    <td key={k}>
                      <Celda v={c.celdas[k]} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {r.conClases && (
        <section className={`${b.t} ${b.s2}`}>
          <Eti ico="diana">Asistencia por clase</Eti>
          <p className={b.peq}>De las reservas con la asistencia marcada, a cuántas viene la gente.</p>
          {r.porClase.length === 0 ? <p className={i.vacio}>Todavía no hay asistencia marcada en este periodo.</p> : <FilasBarra formato={pct} filas={r.porClase} />}
        </section>
      )}
      <section className={`${b.t} ${r.conClases ? b.s2 : b.s4}`}>
        <Eti ico="grupo">Cuánto llevan contigo</Eti>
        <p className={b.peq}>{r.permanenciaMedia === null ? "Todavía no hay personas con bono en vigor." : `Permanencia media de las personas activas: ${num(r.permanenciaMedia, 1)} meses.`}</p>
        <FilasBarra filas={r.permanencia} />
      </section>

      {seriesMes.length > 0 && (
        <TarjetaGrafica titulo="Retención y asistencia mes a mes" icono="lineas" formato="pct" meses={mesesTxt} leyenda={seriesMes.map((x) => ({ n: x.n, c: x.c }))} series={seriesMes} />
      )}

      <TarjetaLista titulo="En riesgo de irse" ico="alerta" n={r.riesgoN} ancho="s2">
        <p className={b.peq}>Llevan días sin venir o sin entrenar, o su bono o plan está a punto de acabar sin otro detrás. Escríbeles antes de que se vayan.</p>
        <ListaPersonas filas={r.riesgo} vacio="Nadie está en riesgo." />
      </TarjetaLista>
      <TarjetaLista titulo="Bonos y planes que se acaban" ico="arena" n={r.seAcaban.length} ancho="s2">
        <p className={b.peq}>Acaban en menos de 14 días y todavía no tienen otro. Es el momento de proponerles renovar.</p>
        <ListaPersonas filas={r.seAcaban} vacio="No hay nada a punto de acabar." />
      </TarjetaLista>
      {r.conClases && (
        <TarjetaLista titulo="Ausencias sin avisar" ico="ausencias" n={r.ausencias.total} ancho="s2">
          <ListaPersonas filas={r.ausencias.lineas} vacio="Nadie ha faltado sin avisar en este periodo." />
        </TarjetaLista>
      )}
      <TarjetaLista titulo="Los más constantes" ico="corazon" n={r.constantes.length} ancho="s2">
        <p className={b.peq}>Las personas que más vienen a las clases que reservan. Un mensaje de ánimo les viene bien.</p>
        <ListaPersonas filas={r.constantes} vacio="Todavía no hay datos." />
      </TarjetaLista>
      <Pendiente ico="alerta" titulo="Motivo de baja" ancho="s4" texto="Cuando registres por qué se va cada persona (precio, horarios, mudanza, lesión…), verás aquí los motivos más repetidos y qué se puede mejorar." />
    </div>
  );
}

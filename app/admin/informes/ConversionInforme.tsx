import type { ReactNode } from "react";
import b from "../../inicio/bento.module.css";
import IconoBento from "../../inicio/IconoBento";
import type { Conversion, Grupo } from "@/lib/informesLeads";
import { Delta, Eti, FilasBarra, ListaPersonas, mesTxt, num, Pendiente, TarjetaLista } from "./ayudas";
import i from "./bentoInformes.module.css";
import { Aro, TarjetaGrafica, TarjetaKpi } from "./piezas";

// Pestaña «Conversión (Leads a Clientes)»: de los contactos que llegan, cuántos acaban siendo clientes. Todo sale de la sección Leads.

// El camino de un lead: cada paso con cuántos llegan y qué parte del paso anterior supone.
function Embudo({ pasos }: { pasos: { nombre: string; n: number }[] }) {
  const mx = Math.max(1, ...pasos.map((p) => p.n));
  return (
    <div className={i.barraF} style={{ gap: 10 }}>
      {pasos.map((p, k) => {
        const antes = k > 0 ? pasos[k - 1].n : 0;
        return (
          <div key={p.nombre} style={{ display: "contents" }}>
            <div>
              <span>{p.nombre}</span>
              <b>{num(p.n)}</b>
            </div>
            <div className={i.pistaF} style={{ height: 12, marginBottom: 2 }}>
              <i style={{ width: `${Math.round((p.n / mx) * 100)}%` }} />
            </div>
            <small className={b.peq} style={{ marginBottom: 6 }}>
              {k === 0 ? "Todos los leads del periodo" : antes > 0 ? `${Math.round((p.n / antes) * 100)} % de los del paso anterior` : "—"}
            </small>
          </div>
        );
      })}
    </div>
  );
}

const pct = (n: number) => `${n} %`;
const filasTasa = (g: Grupo[]) => g.map((x) => ({ texto: `${x.texto} · ${x.leads} ${x.leads === 1 ? "lead" : "leads"}`, valor: x.leads ? Math.round((x.ganados / x.leads) * 100) : 0 }));

export default function ConversionInforme({ c, prueba, filtrado }: { c: Conversion; prueba: { pruebas: number; convertidas: number } | null; filtrado: boolean }): ReactNode {
  if (!c.hayEstados) {
    return (
      <div className={i.caja}>
        <span className={i.icono}>
          <IconoBento n="diana" s={28} />
        </span>
        <h2>Todavía no hay leads</h2>
        <p>Cuando empieces a usar la sección Leads (formularios de tu web o contactos creados a mano), aquí verás cuántos acaban siendo clientes.</p>
      </div>
    );
  }
  const mesesTxt = c.meses.map(mesTxt);
  const serie = (d: number[]) => ({ meses: mesesTxt, d });
  const frenteMes = (d: number[], subeBueno = true) => (d.length >= 2 ? <Delta actual={d[d.length - 1]} antes={d[d.length - 2]} etiqueta="vs mes anterior" subeBueno={subeBueno} /> : null);
  const se = prueba && prueba.pruebas > 0 ? Math.min(prueba.convertidas, prueba.pruebas) : 0;

  return (
    <div className={b.bento}>
      <TarjetaKpi
        titulo="Leads nuevos"
        icono="altas"
        valor={c.leads}
        formato="ent"
        serie={serie(c.serieLeads)}
        exp="Personas que han dejado sus datos en el periodo, por un formulario de tu web o creadas a mano."
        notas={
          <>
            <span className={b.peq}>
              {c.porFormulario} por formulario, {c.aMano} a mano
            </span>
            {frenteMes(c.serieLeads)}
          </>
        }
      />
      <TarjetaKpi
        titulo="Convertidos a cliente"
        icono="grupo"
        valor={c.ganados}
        formato="ent"
        serie={serie(c.serieGanados)}
        exp="De los leads que llegaron en el periodo, los que ahora están en un estado de «Ganado» (se cuentan por el mes en que llegaron)."
        notas={
          <>
            <span className={b.peq}>Han pasado a «Ganado»</span>
            {frenteMes(c.serieGanados)}
          </>
        }
      />
      <TarjetaKpi
        titulo="Tasa de conversión"
        icono="diana"
        valor={c.tasa}
        formato="pct"
        serie={serie(c.serieTasa)}
        exp={`De cada 100 leads que llegaron en el periodo, cuántos acaban siendo clientes (${c.ganados} de ${c.leads}).`}
        notas={
          <>
            <span className={b.peq}>
              {c.ganados} de {c.leads} leads
            </span>
            {frenteMes(c.serieTasa)}
          </>
        }
      />
      <TarjetaKpi
        titulo="Tiempo hasta ser cliente"
        icono="reloj"
        valor={c.tiempoMedio ?? 0}
        textoValor={c.tiempoMedio === null ? "—" : undefined}
        formato="dias"
        serie={serie(c.serieTiempo)}
        exp="Días que pasan, de media, desde que llega el lead hasta que se crea su cuenta de cliente. Cuanto menos, mejor. Solo cuentan los que ya son clientes."
        notas={
          <>
            <span className={b.peq}>Días desde que llega el lead</span>
            {frenteMes(c.serieTiempo, false)}
          </>
        }
      />

      <section className={`${b.t} ${b.s2}`}>
        <Eti ico="diana">El camino de un lead</Eti>
        <p className={b.peq}>Cuántos llegan a cada paso de tu proceso. Los perdidos y los que están en espera solo cuentan en el primer paso.</p>
        {c.pasos.length === 0 ? <p className={i.vacio}>Todavía no hay pasos definidos en Leads.</p> : <Embudo pasos={c.pasos} />}
      </section>

      <div className={`${b.s2} ${i.pila}`}>
        <section className={b.t}>
          <Eti ico="cal">De prueba a alta</Eti>
          <p className={b.peq}>De las personas que prueban una clase, cuántas acaban con un bono.</p>
          {prueba && prueba.pruebas > 0 ? (
            <Aro
              centro={`${Math.round((se / prueba.pruebas) * 100)} %`}
              sub="se apuntan"
              items={[
                { n: "Se apuntan", v: se },
                { n: "No se apuntan", v: Math.max(prueba.pruebas - se, 0) },
              ]}
            />
          ) : (
            <p className={i.vacio}>{filtrado ? "Con este filtro no hay clases de prueba." : "Nadie ha probado una clase en este periodo."}</p>
          )}
        </section>
        <Pendiente ico="euro" titulo="Coste por cliente" texto="Cuando apuntes lo que inviertes en captar (anuncios, ferias, regalos…), verás aquí cuánto te cuesta cada cliente nuevo." />
      </div>

      <section className={`${b.t} ${b.s2}`}>
        <Eti ico="tarjeta">Por origen</Eti>
        <p className={b.peq}>Qué landing o formulario trae leads que se quedan.</p>
        {c.origen.length === 0 ? (
          <p className={i.vacio}>No hay leads en este periodo.</p>
        ) : (
          <div className={i.tablaCaja}>
            <table className={i.tabla}>
              <thead>
                <tr>
                  <th>Origen</th>
                  <th>Leads</th>
                  <th>Clientes</th>
                  <th>Tasa</th>
                </tr>
              </thead>
              <tbody>
                {c.origen.map((o) => (
                  <tr key={o.texto}>
                    <td>{o.texto}</td>
                    <td>{o.leads}</td>
                    <td>{o.ganados}</td>
                    <td>
                      <strong>{o.leads ? Math.round((o.ganados / o.leads) * 100) : 0} %</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className={`${b.t} ${b.s2}`}>
        <Eti ico="grupo">Tasa de conversión por tipo y etiqueta</Eti>
        {c.porTipo.length === 0 && c.porEtiqueta.length === 0 ? (
          <p className={i.vacio}>Todavía no hay leads con tipo o etiqueta en este periodo.</p>
        ) : (
          <>
            {c.porTipo.length > 0 && <FilasBarra formato={pct} filas={filasTasa(c.porTipo)} />}
            {c.porEtiqueta.length > 0 && <FilasBarra formato={pct} filas={filasTasa(c.porEtiqueta)} />}
          </>
        )}
      </section>

      <TarjetaGrafica
        titulo="Leads y clientes mes a mes"
        icono="lineas"
        formato="ent"
        meses={mesesTxt}
        leyenda={[
          { n: "Leads nuevos", c: "var(--acento)" },
          { n: "Convertidos a cliente", c: "var(--c2)" },
        ]}
        series={[
          { n: "Leads nuevos", d: c.serieLeads, c: "var(--acento)" },
          { n: "Convertidos a cliente", d: c.serieGanados, c: "var(--c2)" },
        ]}
      />

      <TarjetaLista titulo="Leads parados" ico="reloj" n={c.parados.length} ancho="s2">
        <p className={b.peq}>Llevan más de 7 días sin cambios. Es buen momento para escribirles.</p>
        <ListaPersonas ruta="/admin/leads" filas={c.parados} vacio="No hay leads parados." />
      </TarjetaLista>
      <TarjetaLista titulo="Ofertas sin respuesta" ico="arena" n={c.ofertas.length} ancho="s2">
        <ListaPersonas ruta="/admin/leads" filas={c.ofertas} vacio="No hay ofertas pendientes de respuesta." />
      </TarjetaLista>
      <TarjetaLista titulo="Pérdidas del periodo" ico="perdidas" n={c.perdidos.length} ancho="s2">
        <ListaPersonas ruta="/admin/leads" filas={c.perdidos} vacio="Nadie se ha perdido en este periodo." />
      </TarjetaLista>
      <Pendiente ico="alerta" titulo="Motivo de pérdida" ancho="s2" texto="Cuando cada lead perdido lleve su motivo (precio, no contesta, eligió otro sitio…), verás aquí por qué se te caen y podrás actuar sobre ello." />
    </div>
  );
}

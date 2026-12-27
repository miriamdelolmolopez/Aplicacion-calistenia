"use client";

import { useRef, useState } from "react";
import { Boton } from "../../../Cliente";
import { quitarReserva } from "../acciones";

export type ReservaFila = { id: string; dia: string; titulo: string; cuando: string; estado: keyof typeof ESTADOS; bono: string; quien: string; devuelta: boolean };

// Colores iguales en la lista y en el calendario.
const ESTADOS = {
  proxima: ["Próxima", ""],
  asistio: ["Asistió", "ok"],
  novino: ["No vino", "mal"],
  cancelo: ["Canceló", "am"],
  anulada: ["Anulada", "n"],
} as const;

const MES = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric", timeZone: "UTC" });
const DIA = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const fechaDe = (dia: string) => new Date(dia + "T12:00:00Z");

export default function Reservas({ persona, filas, tarifas, hoy }: { persona: string; filas: ReservaFila[]; tarifas: { id: string; nombre: string; desde: string; hasta: string }[]; hoy: string }) {
  const [abierta, setAbierta] = useState<"proximas" | "anuladas" | "canceladas" | null>(null);
  const [vista, setVista] = useState<"lista" | "cal">("lista");
  const [tarifa, setTarifa] = useState(tarifas[0]?.id ?? "");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [mes, setMes] = useState(hoy.slice(0, 7));
  const [elegido, setElegido] = useState("");
  const [sube, setSube] = useState(false);
  const ventana = useRef<HTMLDialogElement>(null);

  // Las tarjetas, la lista y el calendario enseñan lo mismo: lo de la tarifa y las fechas elegidas.
  const deTarifa = filas.filter((x) => !tarifa || x.bono === tarifa);
  const enFechas = deTarifa.filter((x) => vista === "cal" || ((!desde || x.dia >= desde) && (!hasta || x.dia <= hasta)));
  // En la lista salen todas, también las que aún no han llegado (marcadas como «Próxima»).
  const historial = enFechas;
  const sinAsistir = (x: ReservaFila) => x.estado !== "proxima" && x.estado !== "asistio" && x.estado !== "novino";
  const grupos = {
    proximas: ["Próximas", enFechas.filter((x) => x.estado === "proxima").reverse()],
    anuladas: ["Anuladas", enFechas.filter((x) => sinAsistir(x) && x.devuelta)],
    canceladas: ["Canceladas", enFechas.filter((x) => sinAsistir(x) && !x.devuelta)],
  } as const;
  const abrir = (k: keyof typeof grupos) => { setAbierta(k); ventana.current?.showModal(); };

  const linea = (x: ReservaFila, quitar = false) => (
    <div className="fila" key={x.id}>
      <div><b>{x.titulo}</b><small>{x.cuando}{x.quien ? ` · ${x.quien}` : ""}</small></div>
      {quitar && x.estado === "proxima" ? (
        <details className="quitar"><summary>Quitar</summary>
          <form action={quitarReserva}><input type="hidden" name="persona" value={persona} /><input type="hidden" name="id" value={x.id} />
            <Boton clase="b s" name="devolver" value="si">Devolviendo crédito</Boton><Boton clase="b x" name="devolver" value="no">Sin devolver</Boton>
          </form>
        </details>
      ) : <span className={"pill " + ESTADOS[x.estado][1]}>{ESTADOS[x.estado][0]}</span>}
    </div>
  );

  const tarjetas = (
    <div className="res-tarjetas">
      {(Object.keys(grupos) as (keyof typeof grupos)[]).map((k) => (
        <button type="button" key={k} onClick={() => abrir(k)}><b>{grupos[k][1].length}</b>{grupos[k][0]}</button>
      ))}
    </div>
  );

  // Con «Tarifa actual» el calendario solo existe entre su inicio y su fin: fuera no se ve ningún día.
  const rango = tarifas.find((t) => t.id === tarifa);
  const inicio = rango?.desde ?? "";
  const fin = rango?.hasta ?? "";
  const dentro = (d: string) => (!inicio || d >= inicio) && (!fin || d <= fin);
  const primero = inicio.slice(0, 7);
  const ultimo = fin.slice(0, 7);
  const enMes = primero && mes < primero ? primero : ultimo && mes > ultimo ? ultimo : mes;
  const [a, m] = enMes.split("-").map(Number);
  const huecos = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7;
  const dias = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const celdas = [...Array<string>(huecos).fill(""), ...Array.from({ length: dias }, (_, i) => `${enMes}-${String(i + 1).padStart(2, "0")}`)].map((d) => (d && dentro(d) ? d : ""));
  // Las semanas que quedan enteras en blanco no ocupan sitio.
  const casillas = Array.from({ length: Math.ceil(celdas.length / 7) }, (_, i) => celdas.slice(i * 7, i * 7 + 7)).filter((semana) => semana.some(Boolean)).flat();
  const mover = (n: number) => { setMes(new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7)); setElegido(""); };
  const delDia = (d: string) => deTarifa.filter((x) => x.dia === d);

  return (
    <>
      <dialog ref={ventana} className="ventana" onClick={(e) => { if (e.target === e.currentTarget) ventana.current?.close(); }}>
        {abierta && (
          <div>
            <div className="flechas"><h2>{grupos[abierta][0]}</h2><button type="button" className="b s" onClick={() => ventana.current?.close()}>Cerrar</button></div>
            <p><small>{abierta === "anuladas" ? "Con el crédito devuelto." : abierta === "canceladas" ? "Sin devolver el crédito." : "Clases reservadas que aún no han llegado."}</small></p>
            <div className="lista">{grupos[abierta][1].length ? grupos[abierta][1].map((x) => linea(x, true)) : <div className="fila"><small>Ninguna</small></div>}</div>
          </div>
        )}
      </dialog>

      <h2>Historial</h2>
      <div className="pildoras">
        <span className="selector">
          <button type="button" aria-pressed={vista === "lista"} onClick={() => setVista("lista")}>Lista</button>
          <button type="button" aria-pressed={vista === "cal"} onClick={() => setVista("cal")}>Calendario</button>
        </span>
        {tarifas.length > 0 && <button type="button" className={"b" + (tarifa ? "" : " s")} aria-pressed={!!tarifa} onClick={() => setTarifa(tarifa ? "" : tarifas[0].id)}>Tarifa actual</button>}
      </div>
      {tarifa && tarifas.length > 1 && (
        <label className="c">Qué tarifa<select value={tarifa} onChange={(e) => setTarifa(e.target.value)}>{tarifas.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}</select></label>
      )}

      {vista === "lista" ? (
        <>
          <div className="dos">
            <label className="c">Desde<input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></label>
            <label className="c">Hasta<input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></label>
          </div>
          {tarjetas}
          <div className="ordenar"><button type="button" className="b s" onClick={() => setSube(!sube)}>{sube ? "↑ Ascendente" : "↓ Descendente"}</button></div>
          <div className="lista">{historial.length ? (sube ? [...historial].reverse() : historial).map((x) => linea(x)) : <div className="fila"><small>No hay reservas aquí</small></div>}</div>
        </>
      ) : (
        <>
          {tarjetas}
          <div className="flechas">
            <button type="button" className="b s" aria-label="Mes anterior" disabled={!!primero && enMes <= primero} onClick={() => mover(-1)}>‹</button>
            <b className="mayus">{MES.format(fechaDe(enMes + "-01"))}</b>
            <button type="button" className="b s" aria-label="Mes siguiente" disabled={!!ultimo && enMes >= ultimo} onClick={() => mover(1)}>›</button>
          </div>
          <div className="mes cal">
            {["L", "M", "X", "J", "V", "S", "D"].map((d) => <span key={d} className="gris">{d}</span>)}
            {casillas.map((d, i) => {
              if (!d) return <span key={"h" + i} />;
              const suyas = delDia(d);
              return (
                <button type="button" key={d} disabled={!suyas.length} aria-pressed={elegido === d} className={d === hoy ? "hoy" : ""} onClick={() => setElegido(elegido === d ? "" : d)}>
                  {Number(d.slice(8))}
                  <span className="puntos">{suyas.map((x) => <i key={x.id} className={"p-" + x.estado + (x.estado === "proxima" || x.estado === "asistio" ? "" : " equis")} title={ESTADOS[x.estado][0]} />)}</span>
                </button>
              );
            })}
          </div>
          <div className="leyenda">{(Object.keys(ESTADOS) as (keyof typeof ESTADOS)[]).map((k) => <span key={k}><i className={"p-" + k + (k === "proxima" || k === "asistio" ? "" : " equis")} />{ESTADOS[k][0]}</span>)}</div>
          {elegido && dentro(elegido) && (
            <>
              <h2 className="mayus">{DIA.format(fechaDe(elegido))}</h2>
              <div className="lista">{delDia(elegido).map((x) => linea(x))}</div>
            </>
          )}
        </>
      )}
    </>
  );
}

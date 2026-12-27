"use client";

import { useState } from "react";
import { Fila, Lista } from "../../ui";

export type Cita = { id: string; fecha: string; nombre: string; detalle: string; href: string; nace?: number }; // nace: año de nacimiento (cumpleaños, se repiten cada año) // fecha: AAAA-MM-DD (la próxima vez)

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const dos = (n: number) => String(n).padStart(2, "0");
const corta = (f: string) => `${Number(f.slice(8))} ${MESES[Number(f.slice(5, 7)) - 1].slice(0, 3).toLowerCase()}`;

// Lo mismo en lista (próximos 30 días) o en calendario (mes a mes).
export default function Agenda({ titulo, citas, hoy, hasta, vacio }: { titulo: string; citas: Cita[]; hoy: string; hasta: string; vacio: string }) {
  const [modo, setModo] = useState<"lista" | "calendario">("lista");
  const [mes, setMes] = useState(hoy.slice(0, 7));
  const [dia, setDia] = useState("");
  const [a, m] = mes.split("-").map(Number);
  const del = (f: string) => citas.filter((c) => (c.nace ? c.fecha.slice(5) === f.slice(5) : c.fecha === f));
  const huecos = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7;
  const dias = Array.from({ length: new Date(Date.UTC(a, m, 0)).getUTCDate() }, (_, i) => `${mes}-${dos(i + 1)}`);
  const mover = (n: number) => { const d = new Date(Date.UTC(a, m - 1 + n, 1)); setMes(d.toISOString().slice(0, 7)); setDia(""); };
  const proximas = citas.filter((c) => c.fecha >= hoy && c.fecha <= hasta).sort((x, y) => x.fecha.localeCompare(y.fecha));
  const fila = (c: Cita, f: string) => <Fila key={c.id + f} href={c.href} t={c.nombre} s={c.nace ? `Cumple ${Number(f.slice(0, 4)) - c.nace} años` : c.detalle} d={<span className={"pill" + (f === hoy ? " am" : " n")}>{f === hoy ? "Hoy" : corta(f)}</span>} />;

  return (
    <>
      <div className="ag-cab">
        <h2>{titulo}</h2>
        <div className="ag-modo">
          {(["lista", "calendario"] as const).map((x) => <button type="button" key={x} className={modo === x ? "b s" : "b x"} aria-pressed={modo === x} onClick={() => setModo(x)}>{x === "lista" ? "Lista" : "Calendario"}</button>)}
        </div>
      </div>
      {modo === "lista" ? (
        <Lista vacio={vacio}>{proximas.map((c) => fila(c, c.fecha))}</Lista>
      ) : (
        <>
          <div className="tarj">
            <div className="ag-mes"><button type="button" className="b x" aria-label="Mes anterior" onClick={() => mover(-1)}>‹</button><b>{MESES[m - 1]} {a}</b><button type="button" className="b x" aria-label="Mes siguiente" onClick={() => mover(1)}>›</button></div>
            <div className="ag-rejilla">
              {["L", "M", "X", "J", "V", "S", "D"].map((x) => <small key={x}>{x}</small>)}
              {Array.from({ length: huecos }, (_, i) => <span key={i} />)}
              {dias.map((d) => { const n = del(d).length; return <button type="button" key={d} className={(n ? "hay" : "") + (d === hoy ? " hoy" : "")} aria-pressed={d === dia} onClick={() => setDia(d === dia ? "" : d)}>{Number(d.slice(8))}{n > 0 && <i>{n}</i>}</button>; })}
            </div>
          </div>
          {dia ? <Lista vacio="Nada ese día">{del(dia).map((x) => fila(x, dia))}</Lista> : <small className="gris">Toca un día marcado para ver quién es.</small>}
        </>
      )}
    </>
  );
}

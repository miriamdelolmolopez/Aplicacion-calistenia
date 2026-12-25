"use client";

import { Fragment, useState } from "react";
import type { Hecho } from "./actividadDe";

const TIPOS = { "": "Todo", reservas: "Reservas", entrenos: "Entrenos", pagos: "Pagos", ficha: "Ficha" };
const ZONA = "Europe/Madrid";
const fecha = (d: string) => new Date(d).toLocaleDateString("es-ES", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long", year: "numeric" });
const reloj = (d: string) => new Date(d).toLocaleTimeString("es-ES", { timeZone: ZONA, hour: "2-digit", minute: "2-digit" });

// A la izquierda, cuándo pasó; a la derecha, qué pasó (y quién, si fue alguien del equipo).
export default function Actividad({ filas }: { filas: Hecho[] }) {
  const [tipo, setTipo] = useState("");
  const [sube, setSube] = useState(false);
  const lista = filas.filter((x) => !tipo || x.tipo === tipo);
  if (sube) lista.reverse();
  return (
    <>
      <div className="ordenar">
        <select className="in" value={tipo} onChange={(e) => setTipo(e.target.value)} aria-label="Qué ver" style={{ marginRight: "auto", width: "auto" }}>{Object.entries(TIPOS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        <button type="button" className="b s" onClick={() => setSube(!sube)}>{sube ? "↑ Más antiguos" : "↓ Más recientes"}</button>
      </div>
      {lista.map((x, i) => (
        <Fragment key={x.cuando + x.texto + i}>
          {(i === 0 || fecha(lista[i - 1].cuando) !== fecha(x.cuando)) && <h2 className="mayus">{fecha(x.cuando)}</h2>}
          <div className="act">
            <time dateTime={x.cuando}>{x.sinHora ? "—" : reloj(x.cuando)}</time>
            <div>
              <b>{x.texto}</b>
              {x.detalle && <small>{x.detalle}</small>}
              {x.quien && <span className="pill">Lo hizo {x.quien}</span>}
            </div>
          </div>
        </Fragment>
      ))}
      {!lista.length && <p><small>Todavía no hay nada.</small></p>}
    </>
  );
}

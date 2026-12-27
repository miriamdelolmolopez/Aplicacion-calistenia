"use client";

import { useState } from "react";

export type Opcion = { id: string; nombre: string; estilo?: React.CSSProperties };

// Desplegable de selección múltiple: lo elegido se ve como etiquetas.
export default function Elegir({ n, t, opciones, elegidas = [], onCambia, vacio = "Elegir…" }: { n: string; t: string; opciones: Opcion[]; elegidas?: string[]; onCambia?: (x: string[]) => void; vacio?: string }) {
  const [sel, setSel] = useState(elegidas);
  const cambia = (id: string) => {
    const x = sel.includes(id) ? sel.filter((y) => y !== id) : [...sel, id];
    setSel(x);
    onCambia?.(x);
  };
  const marcadas = opciones.filter((o) => sel.includes(o.id));
  return (
    <div className="c">{t}
      {marcadas.map((o) => <input key={o.id} type="hidden" name={n} value={o.id} />)}
      <details className="elegir">
        <summary>{marcadas.length ? marcadas.map((o) => <span className="pill" key={o.id} style={o.estilo}>{o.nombre}</span>) : <span className="gris">{vacio}</span>}</summary>
        <div>
          {opciones.length === 0 && <small className="gris">No hay opciones</small>}
          {opciones.map((o) => <label key={o.id}><input type="checkbox" checked={sel.includes(o.id)} onChange={() => cambia(o.id)} /> {o.nombre}</label>)}
        </div>
      </details>
    </div>
  );
}

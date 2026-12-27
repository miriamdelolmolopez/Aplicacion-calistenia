"use client";

import { useState, type ReactNode } from "react";

export type FilaTabla = { id: string; claves: (string | number)[]; fila: ReactNode };

// Tabla con buscador; se ordena pulsando el título de cada columna.
export default function Tabla({ clase, buscar, columnas, filas }: { clase: string; buscar: string; columnas: string[]; filas: FilaTabla[] }) {
  const [q, setQ] = useState("");
  const [orden, setOrden] = useState<{ col: number; alReves: boolean } | null>(null);
  const texto = q.trim().toLowerCase();
  const vistas = filas.filter((f) => !texto || f.claves.join(" ").toLowerCase().includes(texto));
  if (orden) vistas.sort((a, b) => {
    const [x, y] = [a.claves[orden.col], b.claves[orden.col]];
    const r = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "es");
    return orden.alReves ? -r : r;
  });
  return (
    <>
      <input type="search" className="in" placeholder={`Buscar ${buscar}…`} aria-label={`Buscar ${buscar}`} style={{ marginTop: 10, marginBottom: 10, borderRadius: 99 }} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className={"cab te " + clase}>
        {columnas.map((c, i) => (
          <button type="button" key={c} onClick={() => setOrden({ col: i, alReves: orden?.col === i ? !orden.alReves : false })}>{c} <span aria-hidden="true">{orden?.col === i ? (orden.alReves ? "↓" : "↑") : "↕"}</span></button>
        ))}
      </div>
      <div>{vistas.map((f) => <div key={f.id}>{f.fila}</div>)}</div>
      {!vistas.length && <p className="gris">No hay resultados.</p>}
    </>
  );
}

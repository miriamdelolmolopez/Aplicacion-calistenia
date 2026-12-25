"use client";

import { useState } from "react";
import Grafica from "./Grafica";
import type { EjercicioHecho, MarcaDia } from "./admin/clientes/[id]/resumenEntrenos";

const num = (n: number) => n.toLocaleString("es-ES", { maximumFractionDigits: 1 });
const larga = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
// Lo que se puede dibujar de un ejercicio.
const MEDIDAS: [keyof MarcaDia, string, string][] = [["peso", "Peso máximo", "kg"], ["reps", "Repeticiones máximas", "reps"], ["segundos", "Tiempo máximo", "s"], ["metros", "Distancia máxima", "m"], ["kilos", "Kilos movidos", "kg"], ["series", "Series hechas", "series"]];

// Gráfica de un ejercicio en el tiempo y, debajo, cada día.
export default function EvolucionEjercicio({ ejercicio }: { ejercicio: EjercicioHecho }) {
  const hay = MEDIDAS.filter(([k]) => ejercicio.dias.some((d) => Number(d[k]) > 0));
  const [medida, setMedida] = useState<string>(hay[0]?.[0] ?? "series");
  const [k, titulo, unidad] = MEDIDAS.find((x) => x[0] === medida) ?? MEDIDAS[5];
  return (
    <>
      <p><small>{ejercicio.dias.length} {ejercicio.dias.length === 1 ? "vez" : "veces"}</small></p>
      <select className="in" value={k} onChange={(e) => setMedida(e.target.value)} aria-label="Qué dibujar">{hay.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
      <Grafica key={k} titulo={titulo} unidad={unidad} puntos={ejercicio.dias.map((d) => ({ dia: d.dia, v: Number(d[k]) }))} />
      <table className="tabla-mini">
        <thead><tr><th>Día</th><th>Series</th><th>{titulo}</th></tr></thead>
        <tbody>{[...ejercicio.dias].reverse().map((d) => <tr key={d.entreno}><td>{larga(d.dia)}</td><td>{d.series}</td><td>{num(Number(d[k]))} {unidad}</td></tr>)}</tbody>
      </table>
    </>
  );
}

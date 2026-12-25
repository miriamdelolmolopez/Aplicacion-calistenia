"use client";

import { useState } from "react";
import MapaCorporal from "../../../MapaCorporal";
import { nombreMusculo } from "@/lib/ejercicios";
import type { EntrenoResumen } from "./resumenEntrenos";

const DIA = 864e5;
const num = (n: number) => n.toLocaleString("es-ES", { maximumFractionDigits: 1 });
const tiempo = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : `${Math.round(s / 60)} min`);

export default function Estadisticas({ entrenos, hoy }: { entrenos: EntrenoResumen[]; hoy: string }) {
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  if (!entrenos.length) return <p className="centro"><small>Todavía no ha terminado ningún entreno.</small></p>;
  const l = entrenos.filter((e) => (!desde || e.dia >= desde) && (!hasta || e.dia <= hasta));
  const suma = (f: (e: EntrenoResumen) => number) => l.reduce((a, e) => a + f(e), 0);
  const segundos = suma((e) => e.segundos);
  const pautadas = suma((e) => e.pautadas);
  const conEsfuerzo = l.filter((e) => e.esfuerzo);
  // Semanas del periodo elegido (sin fechas, desde el primer entreno hasta hoy).
  const semanas = Math.max(1, (Date.parse(hasta || hoy) - Date.parse(desde || entrenos[0].dia) + DIA) / (7 * DIA));
  const musculos: Record<string, number> = {};
  for (const e of l) for (const [m, v] of Object.entries(e.musculos)) musculos[m] = (musculos[m] ?? 0) + v;
  const total = Object.values(musculos).reduce((a, v) => a + v, 0);
  const tope = Math.max(1, ...Object.values(musculos));
  const cifras: [string, string][] = [
    ["Entrenos terminados", String(l.length)],
    ["Cumplimiento", pautadas ? Math.round((suma((e) => e.hechas) / pautadas) * 100) + " %" : "—"],
    ["Entrenos por semana", num(l.length / semanas)],
    ["Tiempo total", tiempo(segundos)],
    ["Media por entreno", l.length ? tiempo(segundos / l.length) : "—"],
    ["Kilos movidos", num(Math.round(suma((e) => e.kilos))) + " kg"],
    ["Series hechas", String(suma((e) => e.hechas))],
    ["Esfuerzo medio", conEsfuerzo.length ? num(conEsfuerzo.reduce((a, e) => a + e.esfuerzo!, 0) / conEsfuerzo.length) + " / 10" : "—"],
  ];
  return (
    <>
      <div className="dos">
        <label className="c">Desde<input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></label>
        <label className="c">Hasta<input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></label>
      </div>
      {!l.length ? <p className="centro"><small>No hay entrenos en esas fechas.</small></p> : (
        <>
          <div className="est-cifras">{cifras.map(([t, v]) => <div key={t}><b>{v}</b>{t}</div>)}</div>
          <p><small>Cumplimiento: series completadas de las que tenía pautadas.</small></p>
          <h2>Músculos trabajados</h2>
          {!total ? <p><small>Los ejercicios hechos no tienen músculos indicados.</small></p> : (
            <>
              <MapaCorporal intensidades={Object.fromEntries(Object.entries(musculos).map(([k, v]) => [k, Math.max(1, (v / tope) * 5)]))} />
              {Object.entries(musculos).sort((a, b) => b[1] - a[1]).map(([m, v]) => (
                <div key={m} className="reparto"><span>{nombreMusculo(m)}</span><b>{Math.round((v / total) * 100)} %</b><div className="barra"><i style={{ width: (v / tope) * 100 + "%" }} /></div></div>
              ))}
            </>
          )}
        </>
      )}
    </>
  );
}

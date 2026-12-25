"use client";

import { useState } from "react";

export type Punto = { dia: string; v: number };

const corta = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("es-ES", { day: "numeric", month: "short", timeZone: "UTC" });
const num = (n: number) => n.toLocaleString("es-ES", { maximumFractionDigits: 1 });

// Evolución en el tiempo de una sola cifra. Al tocar un punto se ve su valor.
export default function Grafica({ puntos, unidad, titulo }: { puntos: Punto[]; unidad: string; titulo: string }) {
  const [sel, setSel] = useState<number | null>(null);
  if (puntos.length < 2) return <p><small>Cuando lo haga otra vez saldrá aquí su evolución.</small></p>;
  const max = Math.max(...puntos.map((p) => p.v));
  const min = Math.min(...puntos.map((p) => p.v));
  const margen = (max - min) * 0.15 || Math.max(1, max * 0.1);
  const alto = max + margen, bajo = Math.max(0, min - margen);
  const x = (i: number) => 40 + (i / (puntos.length - 1)) * 270;
  const y = (v: number) => 10 + (1 - (v - bajo) / (alto - bajo)) * 110;
  const i = sel !== null && sel < puntos.length ? sel : puntos.length - 1;
  const cambio = puntos[puntos.length - 1].v - puntos[0].v;
  return (
    <figure className="grafica">
      <figcaption><b>{num(puntos[i].v)} {unidad}</b> <small>{corta(puntos[i].dia)} · desde el primer día: {cambio > 0 ? "+" : ""}{num(cambio)} {unidad}</small></figcaption>
      <svg viewBox="0 0 320 140" role="img" aria-label={`Evolución: ${titulo}`}>
        {[max, (max + min) / 2, min].filter((v, k, l) => l.indexOf(v) === k).map((v) => (
          <g key={v}><line x1="40" x2="310" y1={y(v)} y2={y(v)} className="guia" /><text x="34" y={y(v) + 3} textAnchor="end">{num(v)}</text></g>
        ))}
        <polyline points={puntos.map((p, k) => `${x(k)},${y(p.v)}`).join(" ")} />
        {puntos.map((p, k) => (
          <g key={k} onClick={() => setSel(k)} onMouseEnter={() => setSel(k)}>
            <circle cx={x(k)} cy={y(p.v)} r="11" className="toque"><title>{`${corta(p.dia)}: ${num(p.v)} ${unidad}`}</title></circle>
            <circle cx={x(k)} cy={y(p.v)} r={k === i ? 5 : 4} className="punto" />
          </g>
        ))}
        <text x="40" y="136">{corta(puntos[0].dia)}</text>
        <text x="310" y="136" textAnchor="end">{corta(puntos[puntos.length - 1].dia)}</text>
      </svg>
    </figure>
  );
}

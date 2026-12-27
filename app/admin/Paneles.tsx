"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

// Los dos botones redondos de Leads y Clientes: calendario de altas y gráficas.
export default function Paneles({ fechas, hoy, cosa, explica, graficas }: { fechas: string[]; hoy: string; cosa: [string, string]; explica: string; graficas: ReactNode }) {
  const [abierto, setAbierto] = useState<"" | "calendario" | "graficas">("");
  const [mes, setMes] = useState(hoy.slice(0, 7));
  const caja = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: Event) => { if (!caja.current?.contains(e.target as Node)) setAbierto(""); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") setAbierto(""); };
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("pointerdown", fuera); document.removeEventListener("keydown", tecla); };
  }, [abierto]);

  const [a, m] = mes.split("-").map(Number);
  const porDia = new Map<string, number>();
  for (const f of fechas) porDia.set(f, (porDia.get(f) ?? 0) + 1);
  const huecos = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7;
  const dias = Array.from({ length: new Date(Date.UTC(a, m, 0)).getUTCDate() }, (_, i) => `${mes}-${String(i + 1).padStart(2, "0")}`);
  const total = dias.reduce((n, d) => n + (porDia.get(d) ?? 0), 0);
  const mover = (n: number) => setMes(new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7));

  const boton = (x: "calendario" | "graficas", nombre: string, trazo: string) => (
    <button type="button" className="redondo" aria-label={nombre} title={nombre} aria-expanded={abierto === x} onClick={() => setAbierto(abierto === x ? "" : x)}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={trazo} /></svg>
    </button>
  );

  return (
    <div className="paneles" ref={caja}>
      {boton("calendario", "Calendario", "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4")}
      {boton("graficas", "Gráficas", "M4 20h16M7 16v-5M12 16V6M17 16v-8")}
      {abierto === "calendario" && (
        <div className="panel panel-cal">
          <div className="ag-mes"><button type="button" className="b x" aria-label="Mes anterior" onClick={() => mover(-1)}>‹</button><b>{MESES[m - 1]} {a}</b><button type="button" className="b x" aria-label="Mes siguiente" onClick={() => mover(1)}>›</button></div>
          <div className="ag-rejilla">
            {["L", "M", "X", "J", "V", "S", "D"].map((x) => <small key={x}>{x}</small>)}
            {Array.from({ length: huecos }, (_, i) => <span key={i} />)}
            {dias.map((d) => { const n = porDia.get(d) ?? 0; return <span key={d} className={"dia" + (n ? " hay" : "") + (d === hoy ? " hoy" : "")}>{Number(d.slice(8))}{n > 0 && <i>{n}</i>}</span>; })}
          </div>
          <p><small>Este mes: {total} {cosa[total === 1 ? 0 : 1]}. {explica}</small></p>
        </div>
      )}
      {abierto === "graficas" && <div className="panel panel-graf">{graficas}</div>}
    </div>
  );
}

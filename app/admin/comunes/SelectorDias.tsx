"use client";

import estilos from "./comunes.module.css";

const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

// Los siete días de la semana para marcar uno o varios (por ejemplo lunes y miércoles).
// Cada día marcado se envía con el nombre indicado y el número 1 (lunes) a 7 (domingo).
export default function SelectorDias({ nombre, marcados, bloqueados = [] }: { nombre: string; marcados: number[]; bloqueados?: number[] }) {
  return (
    <div className={estilos.selectorDias} role="group" aria-label="Días de la semana">
      {DIAS.map((d, i) => (
        <label key={d} className={estilos.diaCasilla}>
          <input type="checkbox" name={nombre} value={i + 1} defaultChecked={marcados.includes(i + 1)} disabled={bloqueados.includes(i + 1)} />
          <span>{d.slice(0, 3)}</span>
        </label>
      ))}
    </div>
  );
}

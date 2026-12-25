"use client";

import { useState } from "react";

const BASICOS: [string, string][] = [["#ef4444", "Rojo"], ["#f97316", "Naranja"], ["#eab308", "Amarillo"], ["#22c55e", "Verde"], ["#06b6d4", "Turquesa"], ["#2563eb", "Azul"], ["#8b5cf6", "Morado"], ["#ec4899", "Rosa"]];
const HEX = /^#[0-9a-f]{6}$/i;

// Color de un tipo de reserva: ocho básicos y un selector libre (con su código hexadecimal).
export default function ColorTipo({ inicial }: { inicial: string }) {
  const [color, setColor] = useState(inicial);
  const [texto, setTexto] = useState(inicial);
  const propio = !!color && !BASICOS.some(([c]) => c === color);
  const [abierto, setAbierto] = useState(propio);
  const elegir = (c: string) => { setColor(c); setTexto(c); };
  return (
    <fieldset className="colores">
      <legend>Color</legend>
      <input type="hidden" name="color" value={color} />
      <div className="muestras">
        <button type="button" className="muestra ninguno" aria-pressed={!color} title="Sin color" aria-label="Sin color" onClick={() => { elegir(""); setAbierto(false); }} />
        {BASICOS.map(([c, n]) => <button type="button" key={c} className="muestra" style={{ background: c }} aria-pressed={color === c} title={n} aria-label={n} onClick={() => { elegir(c); setAbierto(false); }} />)}
        <button type="button" className="muestra multi" style={propio ? { background: color } : undefined} aria-pressed={propio} title="Otro color" aria-label="Otro color" onClick={() => setAbierto((a) => !a)} />
      </div>
      {abierto && (
        <div className="libre">
          <input type="color" value={color || "#2563eb"} onChange={(e) => elegir(e.target.value)} aria-label="Elegir color" />
          <input className="in" value={texto} maxLength={7} placeholder="#2563eb" aria-label="Código hexadecimal"
            onChange={(e) => { const v = e.target.value.trim(); setTexto(v); const h = v.startsWith("#") ? v : `#${v}`; if (HEX.test(h)) setColor(h.toLowerCase()); }} />
        </div>
      )}
    </fieldset>
  );
}

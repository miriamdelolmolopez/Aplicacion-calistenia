"use client";

import { useState, useTransition } from "react";
import { colorDe, PALETA } from "../leads/tipos";
import { colorAutomatico as colorDeEquipo } from "./colorAutomatico";
import { cambiarColor } from "./coloresAcciones";
import e from "./equipo.module.css";

export { colorDeEquipo };
export type ConColor = { id: string; nombre: string; color?: string };

export function estiloColor(clave: string): React.CSSProperties {
  const c = colorDe(clave);
  return { color: c.fg, background: c.bg };
}

// «Editar propiedad»: cambiar el color de cada rol o de cada centro.
export function EditorColores({ tabla, items }: { tabla: "equipo_roles" | "centros"; items: ConColor[] }) {
  const [pendiente, empezar] = useTransition();
  const [abierto, setAbierto] = useState<string | null>(null);
  const [error, setError] = useState("");
  if (items.length === 0) return <p className={e.vacio}>Todavía no hay nada que colorear.</p>;
  return (
    <div className={e.editor}>
      {items.map((x) => (
        <div key={x.id}>
          <button type="button" className={e.editorFila} onClick={() => setAbierto(abierto === x.id ? null : x.id)} aria-expanded={abierto === x.id}>
            <span className={e.etiqueta} style={estiloColor(colorDeEquipo(x))}>
              {x.nombre}
            </span>
            <span aria-hidden="true">›</span>
          </button>
          {abierto === x.id && (
            <div className={e.paleta}>
              {PALETA.map((p) => (
                <button
                  key={p.valor}
                  type="button"
                  disabled={pendiente}
                  title={p.texto}
                  aria-label={`Color ${p.texto} para ${x.nombre}`}
                  aria-pressed={x.color === p.valor}
                  style={{ background: colorDe(p.valor).bg, borderColor: colorDe(p.valor).fg }}
                  onClick={() => empezar(async () => setError((await cambiarColor(tabla, x.id, p.valor)).error ?? ""))}
                />
              ))}
            </div>
          )}
        </div>
      ))}
      {error && (
        <p className={e.vacio} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

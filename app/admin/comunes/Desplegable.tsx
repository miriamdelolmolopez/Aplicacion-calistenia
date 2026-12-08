"use client";

import { useState } from "react";
import Icono from "../../Icono";
import { colorDe } from "../leads/tipos";
import estilos from "./desplegable.module.css";

export type Opcion = { id: string; nombre: string; detalle?: string; color?: string }; // «detalle» sale como etiqueta suave al lado

// Elegir varios en un desplegable con buscador propio: aguanta listas muy largas sin llenar el formulario.
export default function Desplegable({ etiqueta, nombre, opciones, inicial = [], vacio = "No hay nada que elegir todavía.", alCambiar, apagado, unico }: { etiqueta: string; nombre: string; opciones: Opcion[]; inicial?: string[]; vacio?: string; alCambiar?: (ids: string[]) => void; apagado?: string; unico?: boolean }) {
  const [elegidos, ponerElegidos] = useState<string[]>(inicial);
  const setElegidos = (cambio: (a: string[]) => string[]) => {
    const nuevos = cambio(elegidos);
    ponerElegidos(nuevos);
    alCambiar?.(nuevos);
  };
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const q = busqueda.trim().toLowerCase();
  const visibles = opciones.filter((o) => o.nombre.toLowerCase().includes(q));
  const todos = visibles.length > 0 && visibles.every((o) => elegidos.includes(o.id));
  // «unico»: se elige uno solo y el desplegable se cierra.
  const marcar = (id: string) => {
    if (!unico) return setElegidos((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));
    setElegidos(() => [id]);
    setAbierto(false);
    setBusqueda("");
  };
  const puestos = opciones.filter((o) => elegidos.includes(o.id));

  return (
    <div className={estilos.caja}>
      <span className={estilos.etiqueta}>{etiqueta}</span>
      {puestos.map((o) => (
        <input key={o.id} type="hidden" name={nombre} value={o.id} />
      ))}
      <div className={`${estilos.campo} ${apagado ? estilos.apagado : ""}`}>
        {!unico && !apagado && puestos.length > 0 && (
          <span className={estilos.etiquetas}>
            {puestos.map((o) => (
              <button key={o.id} type="button" onClick={() => marcar(o.id)} aria-label={`Quitar ${o.nombre}`}>
                {o.nombre} <Icono nombre="cerrar" tamano={12} />
              </button>
            ))}
          </span>
        )}
        <button type="button" className={estilos.abrir} disabled={!!apagado} aria-expanded={abierto && !apagado} aria-label={`Elegir en ${etiqueta}`} onClick={() => setAbierto((a) => !a)}>
          <span>{apagado ? apagado : unico && puestos[0] ? puestos[0].nombre : puestos.length === 0 ? "Elegir…" : ""}</span>
          <span aria-hidden="true">{abierto && !apagado ? "▴" : "▾"}</span>
        </button>
      </div>
      {abierto && !apagado && (
        <div className={estilos.panel}>
          <input
            type="search"
            className={estilos.buscar}
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
            placeholder="Buscar…"
            aria-label={`Buscar en ${etiqueta}`}
            autoFocus
          />
          {opciones.length === 0 ? (
            <p className={estilos.vacio}>{vacio}</p>
          ) : (
            <>
              {!unico && (
              <label className={estilos.todos}>
                <input
                  type="checkbox"
                  checked={todos}
                  onChange={() => setElegidos((a) => (todos ? a.filter((id) => !visibles.some((o) => o.id === id)) : [...new Set([...a, ...visibles.map((o) => o.id)])]))}
                />
                <span>{q ? "Seleccionar los resultados" : "Seleccionar todos"}</span>
              </label>
              )}
              <div className={estilos.lista}>
                {visibles.map((o) => (
                  <label key={o.id}>
                    <input type={unico ? "radio" : "checkbox"} checked={elegidos.includes(o.id)} onChange={() => marcar(o.id)} />
                    <span>{o.nombre}</span>
                    {o.detalle && <em className={estilos.detalle} style={o.color ? { color: colorDe(o.color).fg, background: colorDe(o.color).bg } : undefined}>{o.detalle}</em>}
                  </label>
                ))}
                {visibles.length === 0 && <p className={estilos.vacio}>Sin resultados.</p>}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

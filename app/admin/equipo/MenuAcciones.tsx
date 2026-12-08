"use client";

import { useState, useTransition } from "react";
import type { Estado } from "../acciones";
import Flotante from "../leads/Flotante";
import estilos from "../leads/leads.module.css";

export type Accion = { texto: string; hacer?: () => void | Promise<Estado>; peligro?: boolean };

// Los tres puntitos de cada fila. Una acción sin «hacer» sale apagada.
export default function MenuAcciones({ nombre, acciones }: { nombre: string; acciones: Accion[] }) {
  const [boton, setBoton] = useState<HTMLButtonElement | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState("");
  const [pendiente, empezar] = useTransition();
  return (
    <span onClick={(e) => e.stopPropagation()}>
      <button ref={setBoton} type="button" className={estilos.tresPuntosFila} aria-label={`Opciones de ${nombre}`} aria-haspopup="menu" aria-expanded={abierto} onClick={() => { setError(""); setAbierto((a) => !a); }}>
        ⋮
      </button>
      {abierto && (
        <Flotante ancla={boton} ancho={210} etiqueta={`Opciones de ${nombre}`} alCerrar={() => setAbierto(false)}>
          {acciones.map((a) => (
            <button
              key={a.texto}
              type="button"
              className={`${estilos.accionMenu} ${a.peligro ? estilos.accionPeligro : ""}`}
              disabled={pendiente || !a.hacer}
              onClick={() =>
                empezar(async () => {
                  const r = await a.hacer?.();
                  if (r && r.error) setError(r.error);
                  else setAbierto(false);
                })
              }
            >
              {a.texto}
            </button>
          ))}
          {error && (
            <p className={estilos.errorMenu} role="alert">
              {error}
            </p>
          )}
        </Flotante>
      )}
    </span>
  );
}

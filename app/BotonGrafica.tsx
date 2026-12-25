"use client";

import { useRef, useState } from "react";
import EvolucionEjercicio from "./EvolucionEjercicio";
import type { EjercicioHecho } from "./admin/clientes/[id]/resumenEntrenos";

// Icono de gráfica en la esquina de un ejercicio: abre su evolución en una ventana.
export default function BotonGrafica({ ejercicio }: { ejercicio: EjercicioHecho }) {
  const ventana = useRef<HTMLDialogElement>(null);
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <button type="button" className="ico-graf" aria-label={`Ver la evolución de ${ejercicio.nombre}`} title="Ver evolución" onClick={() => { setAbierta(true); ventana.current?.showModal(); }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4v16h16M7 15l4-5 3 3 5-7" /></svg>
      </button>
      <dialog ref={ventana} className="ventana" onClose={() => setAbierta(false)} onClick={(e) => { if (e.target === e.currentTarget) ventana.current?.close(); }}>
        {abierta && (
          <div>
            <div className="flechas"><b>{ejercicio.nombre}</b><button type="button" className="b s" onClick={() => ventana.current?.close()}>Cerrar</button></div>
            <EvolucionEjercicio ejercicio={ejercicio} />
          </div>
        )}
      </dialog>
    </>
  );
}

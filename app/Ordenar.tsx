"use client";

import { useState, type ReactNode } from "react";
import Buscar from "./admin/equipo/Buscar";

// Botón para dar la vuelta al orden de una lista. Lo de dentro tiene que venir ya ordenado.
export default function Ordenable({ children, nombres = ["Más recientes", "Más antiguos"], clase = "lista", antes, buscar, cabecera }: { children: ReactNode; nombres?: [string, string]; clase?: string; antes?: ReactNode; cabecera?: ReactNode; buscar?: string }) {
  const [alReves, setAlReves] = useState(false);
  return (
    <>
      <div className={"ordenar" + (buscar ? " con-buscar" : "")}>
        {buscar && <Buscar que={buscar} />}
        {antes}
        <button type="button" className="b s" onClick={() => setAlReves(!alReves)} aria-label={`Orden: ${nombres[alReves ? 1 : 0]}. Pulsa para cambiarlo`}>{alReves ? "↑" : "↓"} {nombres[alReves ? 1 : 0]}</button>
      </div>
      {cabecera}
      <div className={clase + (alReves ? " al-reves" : "")}>{children}</div>
    </>
  );
}

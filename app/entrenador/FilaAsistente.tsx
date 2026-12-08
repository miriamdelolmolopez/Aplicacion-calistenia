"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { marcarAsistenciaClase } from "../clases/acciones";
import e from "./entrenador.module.css";

// Una persona apuntada a una clase. En clases ya dadas se puede marcar que no vino (y deshacerlo).
export default function FilaAsistente({ reservaId, nombre, prueba, asistencia, editable }: { reservaId: string; nombre: string; prueba: boolean; asistencia: string | null; editable: boolean }) {
  const router = useRouter();
  const [noVino, setNoVino] = useState(asistencia === "no_asistio");
  const [error, setError] = useState("");
  const [pendiente, empezar] = useTransition();

  function cambiar() {
    const nuevo = !noVino;
    setError("");
    empezar(async () => {
      const r = await marcarAsistenciaClase(reservaId, nuevo ? "no_asistio" : null);
      if (!r.ok) {
        setError(r.error ?? "No se ha podido guardar.");
        return;
      }
      setNoVino(nuevo);
      router.refresh();
    });
  }

  return (
    <li className={e.persona}>
      <span className={noVino ? e.tachado : undefined}>{nombre}</span>
      {prueba && <small className={e.etiqueta}>Prueba</small>}
      {editable && (
        <button type="button" className={e.marca} onClick={cambiar} disabled={pendiente} aria-pressed={noVino}>
          {noVino ? "No vino · deshacer" : "Marcar que no vino"}
        </button>
      )}
      {error && <small className={e.error}>{error}</small>}
    </li>
  );
}

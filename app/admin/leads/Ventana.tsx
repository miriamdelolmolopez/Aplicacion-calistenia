"use client";

import type { ReactNode } from "react";
import { createPortal } from "react-dom";

// Ventana emergente. Se cierra con «Cerrar» o pulsando fuera.
export default function Ventana({ titulo, cerrar, children }: { titulo: string; cerrar: () => void; children: ReactNode }) {
  return createPortal(
    <div className="velo" onMouseDown={(e) => e.target === e.currentTarget && cerrar()}>
      <div className="caja" role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="flechas"><h2>{titulo}</h2><button type="button" className="b s" onClick={cerrar}>Cerrar</button></div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

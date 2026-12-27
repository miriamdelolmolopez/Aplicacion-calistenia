import Link from "next/link";
import type { ReactNode } from "react";

// Ficha de edición centrada sobre la pantalla, con ✕ para cerrarla.
export default function Ventana({ titulo, cerrar, children }: { titulo: string; cerrar: string; children: ReactNode }) {
  return (
    <div className="ventana">
      <div className="caja">
        <h1><Link href={cerrar} aria-label="Cerrar">✕</Link> {titulo}</h1>
        {children}
        <p style={{ textAlign: "right" }}><Link className="b x" href={cerrar}>Cancelar</Link></p>
      </div>
    </div>
  );
}

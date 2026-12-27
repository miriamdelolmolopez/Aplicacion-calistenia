import Link from "next/link";
import type { ReactNode } from "react";

// Ficha de edición flotando sobre la lista, con ✕ para cerrarla.
export default function Ventana({ titulo, cerrar, children }: { titulo: string; cerrar: string; children: ReactNode }) {
  return (
    <div className="ficha-v" role="dialog" aria-modal="true" aria-label={titulo}>
      <Link className="fondo" href={cerrar} scroll={false} aria-label="Cerrar" tabIndex={-1} />
      <div className="caja">
        <h1><Link href={cerrar} scroll={false} aria-label="Cerrar">✕</Link> {titulo}</h1>
        {children}
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useRef, useState } from "react";

export type Tarjeta = { texto: string; valor: string; filas: { id: string; t: string; s?: string; d?: string; href: string }[] };

// Las cifras de Inicio: al tocar una se abre la lista en una ventana, sin cambiar de pantalla.
export default function Tarjetas({ tarjetas }: { tarjetas: Tarjeta[] }) {
  const ventana = useRef<HTMLDialogElement>(null);
  const [abierta, setAbierta] = useState<Tarjeta | null>(null);
  return (
    <>
      <div className="kpis">
        {tarjetas.map((t) => (
          <button type="button" key={t.texto} onClick={() => { setAbierta(t); ventana.current?.showModal(); }}><b>{t.valor}</b><small>{t.texto}</small></button>
        ))}
      </div>
      <dialog ref={ventana} className="inf-ventana" onClick={(e) => { if (e.target === ventana.current) ventana.current?.close(); }}>
        <div className="kpi-cab"><b>{abierta?.texto} · {abierta?.valor}</b><button type="button" className="b x" onClick={() => ventana.current?.close()}>Cerrar</button></div>
        <div className="inf-ventana-lista">
          {abierta && !abierta.filas.length && <p className="gris">No hay nada en esta lista.</p>}
          {abierta?.filas.map((f) => <Link key={f.id} href={f.href} className="inf-fila"><span>{f.t}{f.s && <small>{f.s}</small>}</span>{f.d && <b>{f.d}</b>}</Link>)}
        </div>
      </dialog>
    </>
  );
}

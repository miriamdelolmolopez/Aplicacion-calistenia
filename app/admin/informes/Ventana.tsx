"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export type LineaV = { t: string; s?: string; d?: string; href?: string };

// Tarjeta con una cifra grande. Al pulsarla se abre una ventana con el listado que hay detrás.
export default function Ventana({ titulo, valor, pie, tono, lineas, vacio = "Nada que enseñar" }: {
  titulo: string; valor: string; pie?: string; tono?: "sube" | "baja"; lineas: LineaV[]; vacio?: string;
}) {
  const [abierta, setAbierta] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const [alReves, setAlReves] = useState(false);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (abierta && !d.open) d.showModal();
    if (!abierta && d.open) d.close();
  }, [abierta]);
  return (
    <>
      <button type="button" className="stat" onClick={() => setAbierta(true)}>
        <small>{titulo}</small><b className={tono}>{valor}</b>{pie && <small>{pie}</small>}
      </button>
      <dialog ref={ref} className="inf-ventana" onClose={() => setAbierta(false)} onClick={(e) => { if (e.target === ref.current) setAbierta(false); }}>
        <div className="inf-ventana-cab"><h3>{titulo}</h3><button type="button" className="atras" onClick={() => setAbierta(false)}>Cerrar</button></div>
        <div className="inf-ventana-lista">
          {lineas.length > 1 && <div className="ordenar" style={{ padding: "8px 12px 0" }}><button type="button" className="b s" onClick={() => setAlReves(!alReves)}>{alReves ? "↑ Orden inverso" : "↓ Orden normal"}</button></div>}
          {(alReves ? [...lineas].reverse() : lineas).map((l, i) => {
            const dentro = <><span><b>{l.t}</b>{l.s && <small>{l.s}</small>}</span>{l.d && <b>{l.d}</b>}</>;
            return l.href ? <Link key={i} href={l.href} className="inf-fila">{dentro}</Link> : <div key={i} className="inf-fila">{dentro}</div>;
          })}
          {!lineas.length && <small className="gris" style={{ padding: 12 }}>{vacio}</small>}
        </div>
      </dialog>
    </>
  );
}

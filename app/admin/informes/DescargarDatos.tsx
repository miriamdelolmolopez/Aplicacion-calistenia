"use client";

import { useEffect, useRef, useState } from "react";
import b from "../../inicio/bento.module.css";
import IconoBento, { type NombreIconoBento } from "../../inicio/IconoBento";
import i from "./bentoInformes.module.css";

const ARCHIVOS: { tipo: string; titulo: string; ayuda: string; ico: NombreIconoBento }[] = [
  { tipo: "alumnos", titulo: "Alumnos/as", ayuda: "Datos de cada persona y sus servicios. Incluye también a las personas archivadas.", ico: "grupo" },
  { tipo: "pagos", titulo: "Pagos", ayuda: "Todos los pagos con su persona, importe y método.", ico: "euro" },
  { tipo: "bonos", titulo: "Bonos", ayuda: "Bonos comprados, clases restantes y caducidad.", ico: "tarjeta" },
  { tipo: "reservas", titulo: "Historial de clases", ayuda: "Todas las reservas, canceladas y de prueba.", ico: "cal" },
  { tipo: "aceptaciones", titulo: "Aceptaciones legales", ayuda: "Quién aceptó los términos y la privacidad, y cuándo.", ico: "doc" },
];

// Botón «Descargar datos»: abre una ventana con los archivos CSV que se pueden bajar (los mismos de Descargar datos).
export default function DescargarDatos() {
  const [abierto, setAbierto] = useState(false);
  const dlg = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);

  return (
    <>
      <button type="button" className={`${b.btn} ${i.btnPrincipal}`} onClick={() => setAbierto(true)} aria-haspopup="dialog">
        <IconoBento n="descarga" />
        Descargar datos
      </button>
      <dialog
        ref={dlg}
        className={b.detalle}
        onClose={() => setAbierto(false)}
        onClick={(e) => {
          if (e.target === dlg.current) setAbierto(false);
        }}
      >
        {abierto && (
          <div className={b.in}>
            <button type="button" className={b.x} aria-label="Cerrar" onClick={() => setAbierto(false)}>
              <IconoBento n="x" s={18} />
            </button>
            <h2 style={{ fontSize: "1.6rem", letterSpacing: "-0.03em", margin: 0 }}>Descargar datos</h2>
            <p className={i.lineaGris}>Archivos CSV que se abren con Excel o Google Sheets.</p>
            <div className={i.aviso}>
              <IconoBento n="alerta" />
              <span>Contienen datos personales y de salud: guárdalos en un sitio seguro y bórralos cuando ya no los necesites.</span>
            </div>
            <div className={i.todoJunto}>
              <div className="tx" style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                <b>Todo junto (una tabla)</b>
                <small>Una fila por persona y una única fila de títulos, lista para filtrar en Excel: datos personales, bono actual, pagos, clases y aceptaciones.</small>
              </div>
              <a className={i.btnNegro} href="/admin/exportar/todo" download>
                Descargar
              </a>
            </div>
            {ARCHIVOS.map((a) => (
              <div key={a.tipo} className={i.filaDesc}>
                <span className={i.ic}>
                  <IconoBento n={a.ico} />
                </span>
                <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                  <b>{a.titulo}</b>
                  <small>{a.ayuda}</small>
                </div>
                <a className={i.btnNegro} href={`/admin/exportar/${a.tipo}`} download>
                  Descargar
                </a>
              </div>
            ))}
          </div>
        )}
      </dialog>
    </>
  );
}

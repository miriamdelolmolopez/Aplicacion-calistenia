"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import type { Estado } from "../acciones";
import styles from "../admin.module.css";
import AccionesFila from "../comunes/AccionesFila";
import comunes from "../comunes/comunes.module.css";
import BotonDocumento from "../../rutina/BotonDocumento";
import { duplicarRutinaLista, eliminarRutinaLista } from "./acciones";
import type { FilaRutina } from "./ListaRutinas";
import e from "./rutinas.module.css";
import VistaRutina from "./VistaRutina";

const ESTADOS: Record<string, { texto: string; clase: string }> = {
  publicada: { texto: "Publicada", clase: "estadoPublicada" },
  borrador: { texto: "Borrador", clase: "estadoBorrador" },
  historial: { texto: "Historial", clase: "estadoHistorial" },
};
const CLAVE_VISTA = "rutinas-vista";

// Las rutinas de un cliente, en lista o en cuadrícula, con editar, descargar, duplicar y eliminar.
export default function RutinasCliente({ rutinas, alumno }: { rutinas: FilaRutina[]; alumno: string }) {
  const router = useRouter();
  const [vista, setVista] = useState<"lista" | "cuadricula">("lista");
  const [viendo, setViendo] = useState<FilaRutina | null>(null);
  const [aviso, setAviso] = useState<Estado>({});
  const [pendiente, empezar] = useTransition();

  useEffect(() => {
    const guardada = window.localStorage.getItem(CLAVE_VISTA);
    if (guardada === "lista" || guardada === "cuadricula") setVista(guardada);
  }, []);
  function elegirVista(v: "lista" | "cuadricula") {
    setVista(v);
    window.localStorage.setItem(CLAVE_VISTA, v);
  }

  function ejecutar(accion: () => Promise<Estado>) {
    empezar(async () => {
      const r = await accion();
      setAviso(r);
      if (!r.error) router.refresh();
    });
  }

  const resumen = (r: FilaRutina) => `${r.sesiones} ${r.sesiones === 1 ? "sesión" : "sesiones"} · ${r.ejercicios} ejercicios · editada ${r.editada}`;
  const chipEstado = (r: FilaRutina) => (
    <span className={`${styles.estadoChip} ${styles[ESTADOS[r.estado]?.clase ?? "estadoBorrador"]}`}>{ESTADOS[r.estado]?.texto ?? r.estado}</span>
  );
  const acciones = (r: FilaRutina) => (
    <AccionesFila
      nombre={r.nombre}
      extra={<BotonDocumento id={r.id} className={comunes.icono} />}
      ocupado={pendiente}
      alEditar={() => router.push(`/admin/rutinas/${r.id}`)}
      alDuplicar={() => ejecutar(() => duplicarRutinaLista(r.id))}
      alEliminar={() => ejecutar(() => eliminarRutinaLista(r.id))}
    />
  );

  return (
    <div>
      <div className={comunes.barra}>
        <div className={e.vistas} role="group" aria-label="Forma de ver las rutinas">
          <button type="button" aria-pressed={vista === "lista"} onClick={() => elegirVista("lista")}>
            Lista
          </button>
          <button type="button" aria-pressed={vista === "cuadricula"} onClick={() => elegirVista("cuadricula")}>
            Cuadrícula
          </button>
        </div>
      </div>

      {aviso.error && (
        <p className={styles.error} role="alert">
          {aviso.error}
        </p>
      )}
      {aviso.mensaje && (
        <p className={styles.aviso} role="status">
          {aviso.mensaje}
        </p>
      )}

      {vista === "lista" &&
        rutinas.map((r) => (
          <div key={r.id} className={comunes.fila} style={{ alignItems: "flex-start", flexWrap: "wrap" }}>
            <div>
              <button type="button" onClick={() => setViendo(r)} aria-label={`Ver la rutina ${r.nombre}`} style={{ all: "unset", cursor: "pointer", display: "block" }}>
                <strong>{r.nombre}</strong>
                <div className={styles.ayuda}>{resumen(r)}</div>
              </button>
              {chipEstado(r)}
            </div>
            {acciones(r)}
          </div>
        ))}

      {vista === "cuadricula" && (
        <div className={e.cuadricula}>
          {rutinas.map((r) => (
            <div key={r.id} className={e.tarjetaRutina}>
              <button type="button" className={e.tarjetaCuerpo} onClick={() => setViendo(r)} aria-label={`Ver la rutina ${r.nombre}`}>
                <strong>{r.nombre}</strong>
                <span className={styles.ayuda}>{resumen(r)}</span>
              </button>
              <div className={e.tarjetaPie}>
                {chipEstado(r)}
                {acciones(r)}
              </div>
            </div>
          ))}
        </div>
      )}

      {viendo && (
        <VistaRutina
          id={viendo.id}
          nombre={viendo.nombre}
          alumno={alumno}
          cerrar={() => setViendo(null)}
          acciones={{
            ocupado: pendiente,
            alEditar: () => router.push(`/admin/rutinas/${viendo.id}`),
            alDuplicar: () => {
              ejecutar(() => duplicarRutinaLista(viendo.id));
              setViendo(null);
            },
            alEliminar: () => {
              ejecutar(() => eliminarRutinaLista(viendo.id));
              setViendo(null);
            },
          }}
        />
      )}
    </div>
  );
}

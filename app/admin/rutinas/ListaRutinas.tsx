"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import PanelFiltros from "../../PanelFiltros";
import type { Estado } from "../acciones";
import styles from "../admin.module.css";
import AccionesFila from "../comunes/AccionesFila";
import Buscador from "../comunes/Buscador";
import comunes from "../comunes/comunes.module.css";
import Nuevo from "../comunes/Nuevo";
import { duplicarRutinaLista, eliminarRutinaLista } from "./acciones";
import { NuevaRutina, type OpcionRutina } from "./Nueva";
import VistaRutina from "./VistaRutina";
import BotonDocumento from "../../rutina/BotonDocumento";
import e from "./rutinas.module.css";

export type FilaRutina = {
  id: string;
  nombre: string;
  estado: string;
  sesiones: number;
  ejercicios: number;
  editada: string;
};

const ESTADOS: Record<string, { texto: string; clase: string }> = {
  publicada: { texto: "Publicada", clase: "estadoPublicada" },
  borrador: { texto: "Borrador", clase: "estadoBorrador" },
  historial: { texto: "Historial", clase: "estadoHistorial" },
};
const CLAVE_VISTA = "rutinas-vista";

// Rutinas (sesiones por días), sin carpetas. Se pueden ver en lista o en cuadrícula.
export default function ListaRutinas({ rutinas, rutinasBase }: { rutinas: FilaRutina[]; rutinasBase: OpcionRutina[] }) {
  const router = useRouter();
  const [vista, setVista] = useState<"lista" | "cuadricula">("lista");
  const [viendo, setViendo] = useState<FilaRutina | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [estado, setEstado] = useState("todos");
  const [aviso, setAviso] = useState<Estado>({});
  const [pendiente, empezar] = useTransition();

  // Se recuerda la vista elegida en este navegador.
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

  const q = busqueda.trim().toLowerCase();
  const visibles = rutinas.filter(
    (r) =>
      (q === "" || r.nombre.toLowerCase().includes(q)) && (estado === "todos" || r.estado === estado),
  );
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
        <Nuevo etiqueta="Nueva" titulo="Nueva rutina" render={() => <NuevaRutina rutinasBase={rutinasBase} />} />
        <div className={e.vistas} role="group" aria-label="Forma de ver las rutinas">
          <button type="button" aria-pressed={vista === "lista"} onClick={() => elegirVista("lista")}>
            Lista
          </button>
          <button type="button" aria-pressed={vista === "cuadricula"} onClick={() => elegirVista("cuadricula")}>
            Cuadrícula
          </button>
        </div>
      </div>
      <PanelFiltros
        activos={estado !== "todos" ? 1 : 0}
        buscador={<Buscador valor={busqueda} alCambiar={setBusqueda} placeholder="Buscar rutina…" />}
      >
        <div className={styles.campo}>
          <label htmlFor="fr-estado">Estado</label>
          <select id="fr-estado" value={estado} onChange={(ev) => setEstado(ev.target.value)}>
            <option value="todos">Todos</option>
            <option value="publicada">Publicadas</option>
            <option value="borrador">Borradores</option>
            <option value="historial">Historial</option>
          </select>
        </div>
      </PanelFiltros>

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

      {visibles.length === 0 && <p className={comunes.sinResultados}>{rutinas.length === 0 ? "Todavía no hay rutinas. Crea una con «+ Nueva»." : "No hay rutinas con ese filtro."}</p>}

      {vista === "lista" &&
        visibles.map((r) => (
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
          {visibles.map((r) => (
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
          alumno=""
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

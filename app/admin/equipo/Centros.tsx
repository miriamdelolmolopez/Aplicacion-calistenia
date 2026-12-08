"use client";

import { useActionState, useEffect, useState } from "react";
import type { Estado } from "../acciones";
import styles from "../admin.module.css";
import Buscador from "../comunes/Buscador";
import comunes from "../comunes/comunes.module.css";
import Desplegable, { type Opcion } from "../comunes/Desplegable";
import Nuevo from "../comunes/Nuevo";
import PanelCompleto from "../comunes/PanelCompleto";
import s from "../seguimiento/seguimiento.module.css";
import { useEnvio } from "../useEnvio";
import { activarCentro, guardarCentro } from "./centrosAcciones";
import { Etiquetas, useColumnas } from "./columnas";
import e from "./equipo.module.css";
import MenuAcciones from "./MenuAcciones";
import Pila from "./Pila";

export type Centro = {
  id: string;
  nombre: string;
  color?: string;
  tipo?: string;
  activo?: boolean;
  direccion: string;
  poblacion?: string;
  codigo_postal?: string;
  provincia?: string;
  pais?: string;
  telefono: string;
  email?: string;
  tipos_clase: string[];
  miembros: string[];
  clientes: number;
};

function useCerrarAlGuardar(estado: Estado, cerrar: () => void) {
  useEffect(() => {
    if (!estado.mensaje) return;
    const t = setTimeout(cerrar, 800);
    return () => clearTimeout(t);
  }, [estado, cerrar]);
}

function Mensajes({ estado }: { estado: Estado }) {
  return (
    <>
      {estado.error && (
        <p className={styles.error} role="alert">
          {estado.error}
        </p>
      )}
      {estado.mensaje && (
        <p className={styles.aviso} role="status">
          {estado.mensaje}
        </p>
      )}
    </>
  );
}

const LUGAR = [
  { nombre: "direccion", etiqueta: "Dirección", max: 200 },
  { nombre: "poblacion", etiqueta: "Ciudad", max: 80 },
  { nombre: "codigo_postal", etiqueta: "Código postal", max: 12 },
  { nombre: "provincia", etiqueta: "Provincia", max: 80 },
  { nombre: "pais", etiqueta: "País", max: 80 },
] as const;

function FormCentro({ centro, equipo, tiposClase, cerrar }: { centro?: Centro; equipo: Opcion[]; tiposClase: Opcion[]; cerrar: () => void }) {
  const [estado, accion, pendiente] = useActionState<Estado, FormData>(guardarCentro, {});
  const { ref, alEnviar } = useEnvio(accion, estado, false);
  const [tipo, setTipo] = useState(centro?.tipo ?? "presencial");
  useCerrarAlGuardar(estado, cerrar);
  return (
    <form ref={ref} onSubmit={alEnviar} className={styles.tarjeta}>
      {centro && <input type="hidden" name="id" value={centro.id} />}
      <div className={styles.campo}>
        <label htmlFor="ce-nombre">Nombre de la ubicación</label>
        <input id="ce-nombre" name="nombre" required maxLength={80} defaultValue={centro?.nombre ?? ""} />
      </div>
      <fieldset className={styles.grupo}>
        <legend>Tipo</legend>
        {[
          ["presencial", "Presencial / Local físico"],
          ["online", "Virtual / Online"],
        ].map(([valor, texto]) => (
          <label key={valor} className={styles.casilla}>
            <input type="radio" name="tipo" value={valor} checked={tipo === valor} onChange={() => setTipo(valor)} />
            <span>{texto}</span>
          </label>
        ))}
      </fieldset>
      {tipo === "presencial" &&
        LUGAR.map((l) => (
          <div key={l.nombre} className={styles.campo}>
            <label htmlFor={`ce-${l.nombre}`}>{l.etiqueta}</label>
            <input id={`ce-${l.nombre}`} name={l.nombre} maxLength={l.max} defaultValue={centro?.[l.nombre] ?? ""} />
          </div>
        ))}
      <div className={styles.campo}>
        <label htmlFor="ce-tel">Teléfono</label>
        <input id="ce-tel" name="telefono" type="tel" maxLength={30} defaultValue={centro?.telefono ?? ""} />
      </div>
      <div className={styles.campo}>
        <label htmlFor="ce-email">Email de contacto</label>
        <input id="ce-email" name="email" type="email" maxLength={160} defaultValue={centro?.email ?? ""} />
      </div>
      <Desplegable etiqueta="Asignar miembros del equipo" nombre="miembros" opciones={equipo} inicial={centro?.miembros} vacio="Todavía no hay nadie en el equipo." />
      <Desplegable etiqueta="Tipos de clase" nombre="tipos_clase" opciones={tiposClase} inicial={centro?.tipos_clase} vacio="Todavía no hay tipos de clase: se crean en Reservas." />
      <Mensajes estado={estado} />
      <button type="submit" className={styles.boton} disabled={pendiente}>
        {centro ? "Guardar" : "Crear"}
      </button>
    </form>
  );
}

const direccionCorta = (c: Centro) => (c.tipo === "online" ? "Online" : [c.direccion, c.poblacion].filter(Boolean).join(", "));

export default function Centros({ centros, equipo, tiposClase }: { centros: Centro[]; equipo: Opcion[]; tiposClase: Opcion[] }) {
  const [busqueda, setBusqueda] = useState("");
  const [editando, setEditando] = useState<string | null>(null);
  const q = busqueda.trim().toLowerCase();
  const abierto = centros.find((c) => c.id === editando);
  const suEquipo = (c: Centro) => equipo.filter((m) => c.miembros.includes(m.id)).map((m) => m.nombre);
  const estadoDe = (c: Centro) => (c.activo === false ? "Inactivo" : "Activo");
  const { filas, cabeceras, ventana, celdas } = useColumnas(
    centros.filter((c) => `${c.nombre} ${direccionCorta(c)}`.toLowerCase().includes(q)),
    [
      { clave: "centro", titulo: "Ubicación", descripcion: "Nombre y dirección.", filtro: "texto", valores: (c) => [c.nombre, direccionCorta(c)] },
      { clave: "contacto", titulo: "Teléfono / Contacto", descripcion: "Cómo contactar.", filtro: "texto", valores: (c) => [c.telefono, c.email ?? ""].filter(Boolean) },
      { clave: "equipo", titulo: "Equipo", descripcion: "Quién trabaja en él.", filtro: "opciones", valores: suEquipo },
      { clave: "clientes", titulo: "Clientes activos", descripcion: "Alumnos vinculados.", filtro: "opciones", valores: (c) => [String(c.clientes)] },
      { clave: "estado", titulo: "Estado", descripcion: "Activo o inactivo.", filtro: "opciones", valores: (c) => [estadoDe(c)] },
    ],
    "equipo-columnas-ubicaciones",
  );

  return (
    <section className={styles.tarjeta}>
      <div>
        <div className={comunes.barra}>
          <Nuevo titulo="Nueva ubicación" render={(cerrar) => <FormCentro equipo={equipo} tiposClase={tiposClase} cerrar={cerrar} />} />
        </div>
        <div style={{ display: "flex", marginBottom: 14 }}>
          <Buscador valor={busqueda} alCambiar={setBusqueda} placeholder="Buscar ubicación…" />
        </div>
        <table className={s.tabla}>
          <thead>
            <tr>
              {cabeceras}
              <th aria-label="Acciones" />
            </tr>
          </thead>
          <tbody>
            {filas.map((c) => {
              const personas = equipo.filter((m) => c.miembros.includes(m.id));
              return (
                <tr key={c.id} className={e.fila} onClick={() => setEditando(c.id)}>
                  {celdas({
                    centro: (
                      <td className={e.doble}>
                        <button type="button" className={e.enlace}>
                          {c.nombre}
                        </button>
                        <small>{direccionCorta(c)}</small>
                      </td>
                    ),
                    contacto: (
                      <td className={e.doble}>
                        {c.telefono || c.email || (c.tipo === "online" ? <Etiquetas de={["Sede Online"]} color={() => "azul"} /> : "—")}
                        {c.telefono && c.email && <small>{c.email}</small>}
                      </td>
                    ),
                    equipo: (
                      <td>
                        <Pila personas={personas} uno="miembro" varios="miembros" />
                      </td>
                    ),
                    clientes: (
                      <td>
                        {c.clientes} {c.clientes === 1 ? "alumno" : "alumnos"}
                      </td>
                    ),
                    estado: (
                      <td>
                        <Etiquetas de={[estadoDe(c)]} color={() => (c.activo === false ? "gris" : "verde")} />
                      </td>
                    ),
                  })}
                  <td>
                    <MenuAcciones
                      nombre={c.nombre}
                      acciones={[
                        { texto: "Editar ubicación", hacer: () => setEditando(c.id) },
                        c.activo === false
                          ? { texto: "Activar", hacer: () => activarCentro(c.id, true) }
                          : { texto: "Desactivar", peligro: true, hacer: () => activarCentro(c.id, false) },
                      ]}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {ventana}
        {centros.length === 0 && <p className={styles.ayuda}>Todavía no hay ninguna ubicación.</p>}
      </div>
      {abierto && (
        <PanelCompleto titulo={`Editar ${abierto.nombre}`} cerrar={() => setEditando(null)}>
          <FormCentro centro={abierto} equipo={equipo} tiposClase={tiposClase} cerrar={() => setEditando(null)} />
        </PanelCompleto>
      )}
    </section>
  );
}

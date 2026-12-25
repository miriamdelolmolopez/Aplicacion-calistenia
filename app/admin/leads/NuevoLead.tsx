"use client";

import { useActionState, useEffect } from "react";
import styles from "../admin.module.css";
import { useEnvio } from "../useEnvio";
import estilos from "./leads.module.css";
import { crearLead } from "./acciones";
import SelectorEtiquetas from "./SelectorEtiquetas";
import SelectorOpciones from "./SelectorOpciones";
import Ventana from "./Ventana";
import SelectorTipo from "./SelectorTipo";
import type { ItemColor } from "./tipos";

// Formulario para crear un lead a mano.
export default function NuevoLead({ etiquetas, tipos, origenes, alCerrar }: { etiquetas: ItemColor[]; tipos: ItemColor[]; origenes: ItemColor[]; alCerrar: () => void }) {
  const [estado, accion, pendiente] = useActionState(crearLead, {});
  const { ref, alEnviar } = useEnvio(accion, estado, true);
  useEffect(() => { if (estado.mensaje && !estado.error) alCerrar(); }, [estado]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Ventana titulo="Crear lead" cerrar={alCerrar}>
      <div className={estilos.panelNuevo}>
      <form ref={ref} onSubmit={alEnviar} className={estilos.formulario}>
        <div className={styles.campo}>
          <label htmlFor="nl-nombre">Nombre *</label>
          <input id="nl-nombre" name="nombre" required maxLength={80} />
        </div>
        <div className={styles.campo}>
          <label htmlFor="nl-apellidos">Apellidos</label>
          <input id="nl-apellidos" name="apellidos" maxLength={120} />
        </div>
        <div className={styles.campo}>
          <label htmlFor="nl-telefono">Teléfono</label>
          <input id="nl-telefono" name="telefono" type="tel" maxLength={30} />
        </div>
        <div className={styles.campo}>
          <label htmlFor="nl-email">Email *</label>
          <input id="nl-email" name="email" type="email" required maxLength={200} />
        </div>
        <SelectorTipo id="nl-tipo" tipos={tipos} inicial={null} />
        <div className={styles.campo}>
          <span className={estilos.etiquetaCampo}>Origen</span>
          <SelectorOpciones tabla="origenes" opciones={origenes} multiple={false} valores={[]} nombreCampo="origen" vacio="Manual" />
        </div>
        <div className={styles.campo}>
          <label htmlFor="nl-pais">País</label>
          <input id="nl-pais" name="pais" maxLength={60} />
        </div>
        <div className={styles.campo}>
          <label htmlFor="nl-idioma">Idioma *</label>
          <select id="nl-idioma" name="idioma" defaultValue="es">
            <option value="es">Español (ES)</option>
            <option value="en">English (EN)</option>
          </select>
        </div>
        <div className={`${styles.campo} ${estilos.ancho2}`}>
          <span className={estilos.etiquetaCampo}>Etiquetas</span>
          <SelectorEtiquetas etiquetas={etiquetas} iniciales={[]} />
        </div>
        <div className={`${styles.campo} ${estilos.ancho2}`}>
          <label htmlFor="nl-notas">Notas del lead</label>
          <input id="nl-notas" name="notas" maxLength={4000} />
        </div>
        {estado.error && <p className={`${styles.error} ${estilos.ancho}`}>{estado.error}</p>}
        {estado.mensaje && <p className={`${styles.aviso} ${estilos.ancho}`}>{estado.mensaje}</p>}
        <div className={`${estilos.acciones} ${estilos.ancho}`}>
          <button type="submit" className={styles.boton} disabled={pendiente}>
            {pendiente ? "Creando…" : "Crear lead"}
          </button>
        </div>
      </form>
      </div>
    </Ventana>
  );
}

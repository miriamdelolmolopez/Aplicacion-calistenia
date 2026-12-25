"use client";

import { useState } from "react";
import { Boton } from "../../../Cliente";
import { editarBono, quitarBono } from "../acciones";

export type DatosBono = { id: string; nombre: string; resumen: string; tipo: string; desde: string; hasta: string; quedan: number; online: boolean; pools: { clave: string; nombre: string; quedan: number }[] };

export default function Bono({ persona, b, tarifas }: { persona: string; b: DatosBono; tarifas: { id: string; nombre: string; online: boolean }[] }) {
  const [abierto, setAbierto] = useState(false);
  const [tipo, setTipo] = useState(b.tipo);
  const online = tarifas.find((t) => t.id === tipo)?.online ?? b.online;
  const oculto = <><input type="hidden" name="persona" value={persona} /><input type="hidden" name="id" value={b.id} /></>;
  return (
    <div className="tarj">
      <div className="linea" style={{ alignItems: "center" }}>
        <div><b>{b.nombre}</b><br /><small>{b.resumen}</small></div>
        <button type="button" className="icono" aria-label={`Editar ${b.nombre}`} aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3" /></svg>
        </button>
        <form action={quitarBono}>{oculto}
          <Boton clase="icono rojo" etiqueta={`Borrar ${b.nombre}`} confirma={`¿Quitar «${b.nombre}»? Lo ya cobrado se queda en pagos.`}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v5M14 11v5" /></svg>
          </Boton>
        </form>
      </div>
      {abierto && (
        <form action={editarBono} style={{ marginTop: 10 }}>{oculto}
          <label className="c">Servicio<select name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}>{tarifas.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}</select></label>
          <div className="dos">
            <label className="c">Empieza<input type="date" name="desde" defaultValue={b.desde} /></label>
            <label className="c">Termina<input type="date" name="hasta" defaultValue={b.hasta} /></label>
          </div>
          {!online && !b.pools.length && <label className="c">Clases que le quedan por hacer (contando las reservadas)<input type="number" name="clases" min={0} max={500} defaultValue={b.quedan} /></label>}
          {!online && tipo === b.tipo && b.pools.length > 0 && (
            <div className="dos">{b.pools.map((p) => <label className="c" key={p.clave}>{p.nombre} · por hacer<input type="number" name={"p_" + p.clave} min={0} max={500} defaultValue={p.quedan} /></label>)}</div>
          )}
          <Boton clase="b ancho">Guardar</Boton>
        </form>
      )}
    </div>
  );
}

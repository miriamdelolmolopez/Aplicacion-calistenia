"use client";

import { useRef, useState } from "react";
import { Boton } from "../../../Cliente";
import { ponerRutina } from "../acciones";
import { crear } from "../../entreno/acciones";

type Modelo = { id: string; nombre: string; etiquetas: string[] };

// «+ Crear rutina»: una ventana con dos pestañas, rutina nueva o copiada de la biblioteca.
export default function CrearRutina({ persona, modelos }: { persona: string; modelos: Modelo[] }) {
  const ventana = useRef<HTMLDialogElement>(null);
  const [pestana, setPestana] = useState<"nueva" | "biblioteca">("nueva");
  const [q, setQ] = useState("");
  const [etiqueta, setEtiqueta] = useState("");
  const oculto = <input type="hidden" name="persona" value={persona} />;
  const limpio = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const etiquetas = [...new Set(modelos.flatMap((m) => m.etiquetas))].sort();
  const lista = modelos.filter((m) => limpio(m.nombre).includes(limpio(q)) && (!etiqueta || m.etiquetas.includes(etiqueta)));
  return (
    <div>
      <button type="button" className="b" style={{ margin: "4px 0 10px" }} onClick={() => { setPestana("nueva"); ventana.current?.showModal(); }}>+ Crear rutina</button>
      <dialog ref={ventana} className="ventana" onClick={(e) => { if (e.target === e.currentTarget) ventana.current?.close(); }}>
        <div>
          <div className="flechas"><b>Crear rutina</b><button type="button" className="b s" onClick={() => ventana.current?.close()}>Cerrar</button></div>
          <div className="selector dos-pestanas">
            <button type="button" aria-pressed={pestana === "nueva"} onClick={() => setPestana("nueva")}>Nueva</button>
            <button type="button" aria-pressed={pestana === "biblioteca"} onClick={() => setPestana("biblioteca")}>Biblioteca</button>
          </div>
          {pestana === "nueva" ? (
            <form action={crear}>{oculto}<label className="c">Nombre<input name="nombre" required minLength={2} maxLength={80} /></label><Boton clase="b ancho">Crear</Boton></form>
          ) : (
            <>
              <input className="in" type="search" placeholder="Buscar" aria-label="Buscar rutina" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: "100%", marginBottom: 8 }} />
              <select className="in" aria-label="Filtrar por etiqueta" value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} style={{ width: "100%", marginBottom: 8 }}>
                <option value="">Todas las etiquetas</option>{etiquetas.map((x) => <option key={x}>{x}</option>)}
              </select>
              <form action={ponerRutina} className="lista">{oculto}
                {lista.map((m) => <button key={m.id} className="fila" name="rutina" value={m.id}><div><b>{m.nombre}</b>{m.etiquetas.length > 0 && <small>{m.etiquetas.join(" · ")}</small>}</div><span className="gris">›</span></button>)}
                {!lista.length && <div className="fila"><small>{modelos.length ? "No hay ninguna así." : "Todavía no hay rutinas en la biblioteca."}</small></div>}
              </form>
            </>
          )}
        </div>
      </dialog>
    </div>
  );
}

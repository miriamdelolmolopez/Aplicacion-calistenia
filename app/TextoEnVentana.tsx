"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { analizarTexto } from "@/lib/legalTexto";
import { Bloques } from "./legal/PaginaLegal";

// Abre un texto legal en una ventana encima de la pantalla: solo ese texto y, al cerrarla,
// se sigue donde se estaba (sin perder lo escrito).
export default function TextoEnVentana({ clave, nombre, en = false, clase }: { clave: string; nombre: string; en?: boolean; clase?: string }) {
  const ventana = useRef<HTMLDialogElement>(null);
  const [texto, setTexto] = useState<string | null>(null);
  const abrir = () => {
    ventana.current?.showModal();
    if (texto !== null) return;
    createClient().from("textos_legales").select("contenido").eq("documento", clave).eq("vigente", true).maybeSingle()
      .then(({ data, error }) => { if (!error) setTexto((data?.contenido as string | undefined) ?? (en ? "This text is not published yet." : "Este texto todavía no está publicado.")); });
  };
  const partes = texto === null ? null : analizarTexto(texto);
  return (
    <>
      <button type="button" className={clase ?? "enlace-texto"} onClick={abrir}><span>{nombre}</span>{clase === "doc-legal" && <span aria-hidden="true">›</span>}</button>
      <dialog ref={ventana} className="ventana" onClick={(e) => {
        // Dentro de una casilla, pulsar en la ventana no debe marcarla.
        e.preventDefault();
        if (e.target === e.currentTarget) ventana.current?.close();
      }}>
        <div>
          <h2>{nombre}</h2>
          {partes ? (
            <>
              <Bloques bloques={partes.intro} />
              {partes.secciones.map((s) => <section key={s.titulo}><h2>{s.titulo}</h2><Bloques bloques={s.bloques} /></section>)}
            </>
          ) : <p><small>{en ? "Loading…" : "Cargando…"}</small></p>}
          <button type="button" className="b ancho" style={{ position: "sticky", bottom: 0 }} onClick={() => ventana.current?.close()}>{en ? "Go back" : "Volver"}</button>
        </div>
      </dialog>
    </>
  );
}

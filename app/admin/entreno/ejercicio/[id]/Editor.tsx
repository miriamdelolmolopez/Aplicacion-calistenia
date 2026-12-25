"use client";

import { useState, useTransition } from "react";
import { MUSCULOS, TIPOS } from "@/lib/ejercicios";
import { DIFICULTADES_NUEVAS } from "@/lib/entrenamiento";
import { Elegir, ElegirVarios, EtiquetasLibres } from "../../Selectores";
import { Boton } from "../../../../Cliente";
import { crearEjercicioCompleto, guardarEjercicio } from "../../acciones";

export type Ejercicio = { nombre: string; tipo: string; dificultad: string; descripcion: string; video: string; etiquetas: string[]; materiales: string[]; musculos: string[] };
export type EjercicioCreado = { id: string; nombre: string; tipo: string; musculo: string; musculos: string[] };

// El primer músculo que se elige es el principal (azul fuerte); después, hasta tres secundarios (azul claro).
function Musculos({ iniciales }: { iniciales: string[] }) {
  const [sel, setSel] = useState(iniciales);
  return (
    <>
      <ElegirVarios titulo="Músculos trabajados" obligatorio estrella max={4} valor={sel} onChange={setSel} placeholder="Buscar músculo"
        name={(i) => (i === 0 ? "principal" : "secundario")} opciones={MUSCULOS.map((m) => ({ valor: m.valor, texto: m.es }))} />
      <small className="gris">El primero es el principal (★); hasta 3 más.</small>
    </>
  );
}

// Con «alGuardar» (popup dentro de una sesión o rutina) se queda en la pantalla; sin él, vuelve a la lista de ejercicios.
export default function Editor({ id, e, etiquetas, materiales, alGuardar }: { id: string | null; e: Ejercicio; etiquetas: string[]; materiales: string[]; alGuardar?: (x: EjercicioCreado) => void }) {
  const [error, setError] = useState("");
  const [pendiente, t] = useTransition();
  const envio = alGuardar
    ? { onSubmit: (ev: React.FormEvent<HTMLFormElement>) => { ev.preventDefault(); const f = new FormData(ev.currentTarget); t(async () => { const r = await crearEjercicioCompleto(f); if (r.ok) alGuardar(r); else setError(r.error); }); } }
    : { action: guardarEjercicio };
  return (
    <form {...envio}>
      {id && <input type="hidden" name="id" value={id} />}
      <input className="ed-titulo" name="nombre" required maxLength={80} defaultValue={e.nombre} placeholder="Nombre del ejercicio *" aria-label="Nombre del ejercicio" />
      <label className="c">Descripción (opcional)<textarea name="descripcion" rows={3} maxLength={1000} defaultValue={e.descripcion} className="ampliable" /></label>
      <label className="c">Contenido multimedia (enlace)<input name="video_url" type="url" defaultValue={e.video} placeholder="https://" /></label>
      <Musculos iniciales={e.musculos} />
      <Elegir titulo="Tipo" name="tipo" valor={e.tipo} obligatorio opciones={TIPOS.map((t) => ({ valor: t.valor, texto: t.es }))} />
      <EtiquetasLibres titulo="Material" campo="material" todas={materiales} valor={e.materiales} />
      <Elegir titulo="Dificultad" name="dificultad" valor={e.dificultad} vacio="Buscar dificultad" opciones={DIFICULTADES_NUEVAS.map((d) => ({ valor: d.valor, texto: d.es }))} />
      <EtiquetasLibres titulo="Etiquetas" campo="etiqueta" todas={etiquetas} valor={e.etiquetas} />
      {error && <small className="mal" role="alert">{error}</small>}
      {alGuardar ? <button type="submit" className="b ancho" disabled={pendiente}>{pendiente ? "Guardando…" : "Añadir"}</button> : <Boton clase="b ancho">{id ? "Guardar" : "Añadir"}</Boton>}
    </form>
  );
}

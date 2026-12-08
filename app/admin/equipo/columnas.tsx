"use client";

import { Fragment, useState } from "react";
import { moverElemento } from "../leads/useArrastre";
import { useOrdenColumnas } from "../leads/useOrdenColumnas";
import { Flecha } from "../leads/FiltroColumna";
import { estiloColor } from "./colores";
import MenuColumna, { type FiltroOpciones, type Sentido } from "../leads/MenuColumna";
import e from "./equipo.module.css";

export type Columna<T> = { clave: string; titulo: string; descripcion: string; filtro: "texto" | "opciones"; valores: (x: T) => string[]; editor?: React.ReactNode };

// Etiquetas suaves para lo que puede ser varias cosas (roles, centros, personas…).
export function Etiquetas({ de, color }: { de: string[]; color?: (t: string) => string }) {
  if (de.length === 0) return <>—</>;
  return (
    <span className={e.etiquetas}>
      {de.map((t) => (
        <span key={t} className={e.etiqueta} style={color ? estiloColor(color(t)) : undefined}>
          {t}
        </span>
      ))}
    </span>
  );
}

// Como en Leads y Clientes: al pulsar el título de una columna se filtra u ordena por ella.
export function useColumnas<T>(elementos: T[], columnas: Columna<T>[], recordar: string) {
  // El orden de las columnas se cambia arrastrando sus títulos y se recuerda en este navegador.
  const [ordenCols, guardarOrden] = useOrdenColumnas(columnas.map((c) => c.clave), recordar);
  const [arrastrada, setArrastrada] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ clave: string; ancla: HTMLElement } | null>(null);
  const [textos, setTextos] = useState<Record<string, string>>({});
  const [opciones, setOpciones] = useState<Record<string, FiltroOpciones | undefined>>({});
  const [orden, setOrden] = useState<{ clave: string; sentido: Sentido } | null>(null);

  let filas = elementos.filter((x) =>
    columnas.every((c) => {
      const v = c.valores(x);
      if (c.filtro === "texto") return v.join(" ").toLowerCase().includes((textos[c.clave] ?? "").toLowerCase());
      const f = opciones[c.clave];
      if (!f) return true;
      if (f.op === "vacio") return v.length === 0;
      if (f.op === "no_vacio") return v.length > 0;
      if (f.valores.length === 0) return true;
      const esta = v.some((y) => f.valores.includes(y));
      return f.op === "es" ? esta : !esta;
    }),
  );
  const porOrden = columnas.find((c) => c.clave === orden?.clave);
  if (porOrden && orden) filas = [...filas].sort((a, b) => porOrden.valores(a).join(", ").localeCompare(porOrden.valores(b).join(", "), "es", { numeric: true }) * (orden.sentido === "asc" ? 1 : -1));

  const col = columnas.find((c) => c.clave === menu?.clave);
  const filtrada = (clave: string) => !!textos[clave] || !!opciones[clave] || orden?.clave === clave;

  const cabeceras = ordenCols.flatMap((k) => columnas.filter((c) => c.clave === k)).map((c) => (
    <th
      key={c.clave}
      draggable
      className={e.arrastrable}
      onDragStart={(ev) => {
        setArrastrada(c.clave);
        ev.dataTransfer.effectAllowed = "move";
        ev.dataTransfer.setData("text/plain", c.clave);
      }}
      onDragOver={(ev) => arrastrada && ev.preventDefault()}
      onDrop={(ev) => {
        ev.preventDefault();
        if (arrastrada && arrastrada !== c.clave) guardarOrden(moverElemento(ordenCols, ordenCols.indexOf(arrastrada), ordenCols.indexOf(c.clave)));
        setArrastrada(null);
      }}
      onDragEnd={() => setArrastrada(null)}
    >
      <button type="button" className={`${e.cabecera} ${filtrada(c.clave) ? e.cabeceraActiva : ""}`} onClick={(ev) => setMenu({ clave: c.clave, ancla: ev.currentTarget })}>
        {c.titulo}
        <Flecha />
      </button>
    </th>
  ));

  const ventana = menu && col && (
    <MenuColumna
      key={col.clave}
      ancla={menu.ancla}
      titulo={col.titulo}
      descripcion={col.descripcion}
      editorPropio={col.editor}
      filtro={col.filtro}
      filtroOpciones={col.filtro === "opciones" ? { opciones: [...new Set(elementos.flatMap(col.valores))].sort((a, b) => a.localeCompare(b, "es", { numeric: true })), valor: opciones[col.clave] } : undefined}
      alFiltrarOpciones={(f) => setOpciones((x) => ({ ...x, [col.clave]: f }))}
      filtroTexto={textos[col.clave] ?? ""}
      alFiltrarTexto={(t) => setTextos((x) => ({ ...x, [col.clave]: t }))}
      sentido={orden?.clave === col.clave ? orden.sentido : null}
      alOrdenar={(sentido) => setOrden({ clave: col.clave, sentido })}
      alCerrar={() => setMenu(null)}
    />
  );

  // Las celdas de una fila, en el mismo orden que los títulos.
  const celdas = (porClave: Record<string, React.ReactNode>) => ordenCols.map((k) => <Fragment key={k}>{porClave[k]}</Fragment>);

  return { filas, cabeceras, ventana, celdas };
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { Boton } from "../../Cliente";
import { crear } from "./acciones";
import { Elegir } from "./Selectores";

export type FilaTabla = { id: string; href: string; nombre: string; creado: string; etiquetas: string[]; celdas: Record<string, string>; filtros: Record<string, string[]> };
type Col = { k: string; t: string; fecha?: boolean };
type Filtro = { k: string; t: string; opciones: [string, string][] };
type Crear = { tipo: "form"; texto: string; clase: string; etiqueta: string } | { tipo: "enlace"; texto: string; href: string };

const limpio = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export default function Tabla({ crear: nuevo, columnas, filtros, filas, duplicar, eliminar, vacio }: {
  crear: Crear; columnas: Col[]; filtros: Filtro[]; filas: FilaTabla[]; duplicar: (f: FormData) => Promise<void>; eliminar: (f: FormData) => Promise<void>; vacio: string;
}) {
  const [q, setQ] = useState("");
  const [ver, setVer] = useState(false);
  const [elegidos, setElegidos] = useState<Record<string, string>>({});
  // Orden: se elige columna pulsando su título; el botón le da la vuelta. «» es el orden en que llegan.
  const [por, setPor] = useState("");
  const [sube, setSube] = useState(true);
  const activos = Object.values(elegidos).filter(Boolean).length;
  const lista = filas.filter((f) => (!q || limpio([f.nombre, ...f.etiquetas, ...Object.values(f.celdas)].join(" ")).includes(limpio(q))) && filtros.every((x) => !elegidos[x.k] || f.filtros[x.k]?.includes(elegidos[x.k])));
  const valor = (f: FilaTabla) => (por === "nombre" ? f.nombre : por === "etiquetas" ? f.etiquetas.join(", ") : f.celdas[por] ?? "");
  const ordenada = por && por !== "creado" ? [...lista].sort((a, b) => valor(a).localeCompare(valor(b), "es", { numeric: true })) : [...lista];
  if (!sube) ordenada.reverse();
  return (
    <div className="et-tabla">
      <div className="et-barra">
        <input type="search" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" />
        <button type="button" className={"b s" + (activos ? " act" : "")} onClick={() => setVer(!ver)}>Filtros{activos ? ` (${activos})` : ""}</button>
        {nuevo.tipo === "enlace" ? <Link className="b" href={nuevo.href}>{nuevo.texto}</Link>
          : <form action={crear}><input type="hidden" name="clase" value={nuevo.clase} /><input type="hidden" name="nombre" value={nuevo.clase === "programa" ? "Rutina nueva" : "Sesión nueva"} /><Boton clase="b">{nuevo.texto}</Boton></form>}
      </div>
      {ver && (
        <div className="tarj et-filtros">
          {filtros.map((x) => (
            <Elegir key={x.k} titulo={x.t} vacio="Todos" valor={elegidos[x.k] ?? ""} onChange={(v) => setElegidos({ ...elegidos, [x.k]: v })} opciones={x.opciones.map(([v, t]) => ({ valor: v, texto: t }))} />
          ))}
          {activos > 0 && <button type="button" className="atras" onClick={() => setElegidos({})}>Quitar filtros</button>}
        </div>
      )}
      <div className="ordenar"><small className="gris" style={{ marginRight: "auto" }}>{lista.length} {lista.length === 1 ? "resultado" : "resultados"}</small><select className="et-ord" aria-label="Ordenar por" value={por} onChange={(e) => setPor(e.target.value)}><option value="">Ordenar por…</option>{columnas.map((c) => <option key={c.k} value={c.k === "creado" ? "" : c.k} disabled={c.k === "creado"}>{c.t}</option>).filter((o) => !o.props.disabled)}</select><button type="button" className="b s" onClick={() => setSube(!sube)}>{sube ? "↓ Orden normal" : "↑ Orden inverso"}</button></div>
      <div className="et-scroll">
        <table className="et">
          <thead><tr>{columnas.map((c) => <th key={c.k}><button type="button" onClick={() => { if (por === c.k) setSube(!sube); else { setPor(c.k); setSube(true); } }}>{c.t}{por === c.k ? (sube ? " ↑" : " ↓") : ""}</button></th>)}<th /></tr></thead>
          <tbody>
            {ordenada.map((f) => (
              <tr key={f.id}>
                {columnas.map((c) => (
                  <td key={c.k} data-t={c.k === "nombre" ? undefined : c.t}>
                    {c.k === "nombre" ? <Link href={f.href}><b>{f.nombre}</b>{c.fecha && <small className="gris">{f.creado}</small>}</Link>
                      : c.k === "etiquetas" ? <Link href={f.href} className="et-chips">{f.etiquetas.length ? f.etiquetas.map((x) => <span className="chip" key={x}>{x}</span>) : <span className="gris">—</span>}</Link>
                      : c.k === "creado" ? <Link href={f.href}>{f.creado}</Link>
                      : <Link href={f.href}>{f.celdas[c.k]}</Link>}
                  </td>
                ))}
                <td className="et-mn">
                  <details className="mn"><summary aria-label="Opciones">⋮</summary>
                    <div>
                      <Link href={f.href}>Editar</Link>
                      <form action={duplicar}><input type="hidden" name="id" value={f.id} /><Boton clase="">Duplicar</Boton></form>
                      <form action={eliminar}><input type="hidden" name="id" value={f.id} /><Boton clase="" confirma={`¿Eliminar «${f.nombre}»?`}>Eliminar</Boton></form>
                    </div>
                  </details>
                </td>
              </tr>
            ))}
            {!lista.length && <tr><td colSpan={columnas.length + 1}><small className="gris">{vacio}</small></td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

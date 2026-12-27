"use client";

import Link from "next/link";
import { useState } from "react";
import { TIPOS } from "./tipos";
import Avatar from "../../Avatar";

export type FilaCliente = { id: string; nombre: string; correo: string; busca: string; servicio: string; duracion: string; servicios: string[]; tipo: string; deuda: string; ubicaciones: string[]; alta: string; foto?: string | null };

type Fila = FilaCliente;
const ORDENES: Record<string, [string, (a: Fila, b: Fila) => number]> = {
  az: ["Nombre A → Z", (a, b) => a.nombre.localeCompare(b.nombre, "es")],
  za: ["Nombre Z → A", (a, b) => b.nombre.localeCompare(a.nombre, "es")],
  nuevos: ["Más recientes primero", (a, b) => b.alta.localeCompare(a.alta)],
  antiguos: ["Más antiguos primero", (a, b) => a.alta.localeCompare(b.alta)],
};

const limpio = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Se filtra mientras se escribe, sin botón de buscar.
export default function Tabla({ antes, filas, servicios, ubicaciones }: { antes?: React.ReactNode; filas: FilaCliente[]; servicios: string[]; ubicaciones: { id: string; nombre: string }[] }) {
  const [q, setQ] = useState("");
  const [abierto, setAbierto] = useState(false);
  const [tipo, setTipo] = useState("");
  const [servicio, setServicio] = useState("");
  const [pago, setPago] = useState("");
  const [ubi, setUbi] = useState("");
  const [orden, setOrden] = useState("az");
  const n = [tipo, servicio, pago, ubi].filter(Boolean).length;
  const lista = filas.filter((c) =>
    (!q || limpio(c.busca).includes(limpio(q.trim()))) && (!tipo || c.tipo === tipo) &&
    (!servicio || (servicio === "-" ? !c.servicios.length : c.servicios.includes(servicio))) &&
    (!pago || (pago === "debe") === !!c.deuda) &&
    (!ubi || (ubi === "-" ? !c.ubicaciones.length : c.ubicaciones.includes(ubi))));
  return (
    <>
      <div className="linea herramientas">
        {antes}
        <input className="in" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar" aria-label="Buscar" />
        <button type="button" className="b s" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>Filtros{n ? ` (${n})` : ""}</button>
        <select className="in" style={{ flex: "0 0 auto", width: "auto" }} value={orden} onChange={(e) => setOrden(e.target.value)} aria-label="Ordenar">{Object.entries(ORDENES).map(([v, [t]]) => <option key={v} value={v}>{t}</option>)}</select>
      </div>
      <div className="rapidos">
        {([["", "Todos"], ["alumno", "Alumnos/as"], ["exalumno", "Exalumnos/as"], ["invitado", "Invitados/as"], ["congelado", "Congelados/as"]] as const).map(([v, texto]) => (
          <button type="button" key={v} className={tipo === v ? "b s" : "b x"} aria-pressed={tipo === v} onClick={() => setTipo(v)}>{texto}</button>
        ))}
      </div>
      {abierto && (
        <div className="filtros">
          <label className="c">Tipo<select value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="">Todos</option>{Object.entries(TIPOS).map(([v, [t]]) => <option key={v} value={v}>{t}</option>)}</select></label>
          <label className="c">Servicio<select value={servicio} onChange={(e) => setServicio(e.target.value)}><option value="">Todos</option><option value="-">Sin tarifa</option>{servicios.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
          <label className="c">Pagos<select value={pago} onChange={(e) => setPago(e.target.value)}><option value="">Todos</option><option value="debe">Con algo pendiente</option><option value="dia">Sin deudas</option></select></label>
          <label className="c">Ubicación<select value={ubi} onChange={(e) => setUbi(e.target.value)}><option value="">Todas</option><option value="-">Sin ubicación</option>{ubicaciones.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}</select></label>
          {n > 0 && <button type="button" className="atras" onClick={() => { setTipo(""); setServicio(""); setPago(""); setUbi(""); }}>Quitar filtros</button>}
        </div>
      )}
      <p style={{ margin: "8px 0" }}><small>Se muestran {lista.length} de {filas.length}</small></p>
      <div className="cab tabla3"><span>Nombre</span><span>Servicio</span><span>Tipo</span></div>
      <div className="lista">
        {[...lista].sort(ORDENES[orden][1]).map((c) => (
          <Link key={c.id} className="fila tabla3" href={`/admin/clientes/${c.id}`}>
            <span className="quien"><Avatar nombre={c.nombre} url={c.foto} /><span><b>{c.nombre}</b><small>{c.correo}</small></span></span>
            <span><span className="t">{c.servicio || "—"}</span><small>{c.duracion}</small></span>
            <span><span className={"pill " + (TIPOS[c.tipo]?.[1] ?? "n")}>{TIPOS[c.tipo]?.[0] ?? c.tipo}</span>{c.deuda && <small style={{ color: "var(--mal)" }}>Debe {c.deuda}</small>}</span>
          </Link>
        ))}
        {!lista.length && <div className="fila"><small>No hay nadie así</small></div>}
      </div>
    </>
  );
}

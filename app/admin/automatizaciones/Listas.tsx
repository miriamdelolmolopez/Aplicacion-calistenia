"use client";

import Link from "next/link";
import { useState } from "react";
import { activar } from "./acciones";

const limpio = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function Barra({ q, setQ, filtro, setFiltro, opciones, orden, setOrden, ordenes }: { q: string; setQ: (x: string) => void; filtro: string; setFiltro: (x: string) => void; opciones: [string, string][]; orden: string; setOrden: (x: string) => void; ordenes: [string, string][] }) {
  return (
    <>
      <input className="in" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar" aria-label="Buscar" />
      <div className="filtros3 dos-f">
        <select className="in" value={filtro} onChange={(e) => setFiltro(e.target.value)} aria-label="Filtrar">{opciones.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        <select className="in" value={orden} onChange={(e) => setOrden(e.target.value)} aria-label="Ordenar">{ordenes.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
      </div>
    </>
  );
}

export type FilaAuto = { id: string; fija: string | null; nombre: string; descripcion: string; resumen: string; activa: boolean; veces: number };

export function ListaAutos({ filas }: { filas: FilaAuto[] }) {
  const [q, setQ] = useState("");
  const [filtro, setFiltro] = useState("");
  const [orden, setOrden] = useState("az");
  const lista = filas
    .filter((f) => (!q || limpio(`${f.nombre} ${f.descripcion} ${f.resumen}`).includes(limpio(q.trim()))) && (!filtro || (filtro === "si" ? f.activa : filtro === "no" ? !f.activa : filtro === "serie" ? !!f.fija : !f.fija)))
    .sort((a, b) => (orden === "veces" ? b.veces - a.veces : (orden === "za" ? -1 : 1) * a.nombre.localeCompare(b.nombre, "es")));
  return (
    <>
      <Barra q={q} setQ={setQ} filtro={filtro} setFiltro={setFiltro} orden={orden} setOrden={setOrden}
        opciones={[["", "Todas"], ["si", "Activas"], ["no", "Apagadas"], ["mias", "Creadas por ti"], ["serie", "De serie"]]}
        ordenes={[["az", "A → Z"], ["za", "Z → A"], ["veces", "Más enviadas"]]} />
      {lista.map((f) => (
        <div className="pers" key={f.id}>
          <Link href={f.fija ? `/admin/automatizaciones/fija/${f.fija}` : `/admin/automatizaciones/${f.id}`} style={{ flex: 1, minWidth: 0 }}>
            <b style={{ display: "block" }}>{f.nombre}</b>
            {f.descripcion && <small style={{ display: "block" }}>{f.descripcion}</small>}
            <small style={{ display: "block" }}>{f.resumen}{f.veces ? ` · ${f.veces} ${f.veces === 1 ? "envío" : "envíos"}` : ""}</small>
          </Link>
          <form action={activar}>
            <input type="hidden" name={f.fija ? "fija" : "id"} value={f.fija ?? f.id} />
            <input type="hidden" name="activa" value={f.activa ? "no" : "si"} />
            <button className={"interruptor" + (f.activa ? " on" : "")} aria-label={f.activa ? `Apagar ${f.nombre}` : `Encender ${f.nombre}`}><i /></button>
          </form>
        </div>
      ))}
      {!lista.length && <p className="centro"><small>No hay ninguna así</small></p>}
    </>
  );
}

export type FilaEnvio = { id: string; auto: string; persona: string; href: string; cuando: string; fecha: string; resumen: string };

export function ListaEnvios({ filas }: { filas: FilaEnvio[] }) {
  const [q, setQ] = useState("");
  const [filtro, setFiltro] = useState("");
  const [orden, setOrden] = useState("nuevo");
  const nombres = [...new Set(filas.map((f) => f.auto))].sort();
  const lista = filas
    .filter((f) => (!q || limpio(`${f.auto} ${f.persona} ${f.resumen}`).includes(limpio(q.trim()))) && (!filtro || f.auto === filtro))
    .sort((a, b) => (orden === "persona" ? a.persona.localeCompare(b.persona, "es") : (orden === "viejo" ? -1 : 1) * b.fecha.localeCompare(a.fecha)));
  return (
    <>
      <Barra q={q} setQ={setQ} filtro={filtro} setFiltro={setFiltro} orden={orden} setOrden={setOrden}
        opciones={[["", "Todas"], ...nombres.map((n) => [n, n] as [string, string])]}
        ordenes={[["nuevo", "Más recientes"], ["viejo", "Más antiguas"], ["persona", "Por persona"]]} />
      {lista.map((f) => (
        <Link className="pers" key={f.id} href={f.href}>
          <span style={{ flex: 1, minWidth: 0 }}>
            <b style={{ display: "block" }}>{f.persona}</b>
            <small style={{ display: "block" }}>{f.auto}{f.resumen ? ` · ${f.resumen}` : ""}</small>
            <small style={{ display: "block" }}>{f.cuando}</small>
          </span>
        </Link>
      ))}
      {!lista.length && <p className="centro"><small>Todavía no se ha enviado nada</small></p>}
    </>
  );
}

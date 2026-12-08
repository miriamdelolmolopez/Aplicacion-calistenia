"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import Avatar from "../../Avatar";
import styles from "../admin.module.css";
import Buscador from "../comunes/Buscador";
import { anadirCliente } from "./acciones";
import type { Cliente } from "./Equipo";
import e from "./equipo.module.css";

// Los clientes de una persona del equipo: buscar, filtrar y añadir.
export default function ClientesDe({ miembroId, asignados, disponibles, ubicaciones, sinUbicacion }: { miembroId: string; asignados: Cliente[]; disponibles: Cliente[]; ubicaciones: Cliente[]; sinUbicacion: boolean }) {
  const [busqueda, setBusqueda] = useState("");
  const [tipo, setTipo] = useState("");
  const [ubicacion, setUbicacion] = useState("");
  const [anadiendo, setAnadiendo] = useState(false);
  const [error, setError] = useState("");
  const [pendiente, empezar] = useTransition();
  const q = busqueda.trim().toLowerCase();
  const lista = (anadiendo ? disponibles : asignados).filter(
    (c) => `${c.nombre} ${c.email ?? ""}`.toLowerCase().includes(q) && (!tipo || c.tipo === tipo) && (!ubicacion || c.todos || c.centros?.includes(ubicacion)),
  );
  const cara = (c: Cliente) => (
    <>
      <Avatar nombre={c.nombre} url={c.foto} tamano={36} />
      <span>
        <b>{c.nombre}</b>
        <small>{c.email}</small>
      </span>
      <em>{c.tipo}</em>
    </>
  );
  return (
    <div className={styles.tarjeta}>
      <div className={e.barraClientes}>
        <Buscador valor={busqueda} alCambiar={setBusqueda} placeholder="Buscar cliente…" />
        <select value={tipo} onChange={(ev) => setTipo(ev.target.value)} aria-label="Filtrar por tipo">
          <option value="">Todos los tipos</option>
          <option>Alumno/a</option>
          <option>Invitado/a</option>
        </select>
        <select value={ubicacion} onChange={(ev) => setUbicacion(ev.target.value)} aria-label="Filtrar por ubicación">
          <option value="">Todas las ubicaciones</option>
          {ubicaciones.map((u) => (
            <option key={u.id} value={u.id}>
              {u.nombre}
            </option>
          ))}
        </select>
        <button type="button" className={e.sumar} aria-pressed={anadiendo} title={anadiendo ? "Volver a sus clientes" : "Añadir clientes"} aria-label={anadiendo ? "Volver a sus clientes" : "Añadir clientes"} onClick={() => setAnadiendo((a) => !a)}>
          {anadiendo ? "←" : "+"}
        </button>
      </div>
      {anadiendo && <p className={styles.ayuda}>{sinUbicacion ? "Asigna primero una ubicación a esta persona para poder añadirle clientes." : "Pulsa «Añadir» en quien quieras."}</p>}
      <ul className={e.listaClientes}>
        {lista.map((c) => (
          <li key={c.id}>
            {anadiendo ? (
              <>
                {cara(c)}
                <button type="button" className={styles.botonSecundario} disabled={pendiente} onClick={() => empezar(async () => setError((await anadirCliente(miembroId, c.id)).error ?? ""))}>
                  Añadir
                </button>
              </>
            ) : (
              <Link href={`/admin/usuarios/${c.id}`}>{cara(c)}</Link>
            )}
          </li>
        ))}
      </ul>
      {lista.length === 0 && !(anadiendo && sinUbicacion) && <p className={styles.ayuda}>{anadiendo ? "No queda nadie por añadir." : "No hay clientes que mostrar."}</p>}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

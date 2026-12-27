"use client";

import { useState } from "react";
import Avatar from "../Avatar";

export type Apuntado = { id: string; nombre: string; foto: string | null };

// Quién tiene reserva en la clase. Al tocar una cara sale su nombre.
export default function Apuntados({ gente }: { gente: Apuntado[] }) {
  const [elegido, setElegido] = useState("");
  if (!gente.length) return null;
  return (
    <span className="apuntados">
      {gente.map((p) => (
        <button type="button" key={p.id} aria-label={p.nombre} aria-pressed={elegido === p.id} onClick={() => setElegido(elegido === p.id ? "" : p.id)}>
          <Avatar nombre={p.nombre} url={p.foto} />
        </button>
      ))}
      {elegido && <b>{gente.find((p) => p.id === elegido)?.nombre}</b>}
    </span>
  );
}

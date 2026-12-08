"use client";

import { useEffect, useState } from "react";
import { obtenerConversaciones } from "./acciones";
import { EVENTO_SIN_LEER } from "./sinLeer";
import estilos from "./etiquetaChats.module.css";

const CADA = 30_000;

// Etiqueta azul con el total de mensajes sin leer, junto al botón «Chats» de la barra lateral.
export default function EtiquetaChats() {
  const [total, setTotal] = useState(0);

  useEffect(() => {
    let vigente = true;
    const leer = () =>
      obtenerConversaciones()
        .then((c) => vigente && setTotal(c.reduce((s, x) => s + x.sinLeer, 0)))
        .catch(() => {});
    leer();
    const t = setInterval(() => document.visibilityState === "visible" && leer(), CADA);
    const alAvisar = (e: Event) => setTotal(Number((e as CustomEvent<number>).detail) || 0);
    window.addEventListener(EVENTO_SIN_LEER, alAvisar);
    return () => {
      vigente = false;
      clearInterval(t);
      window.removeEventListener(EVENTO_SIN_LEER, alAvisar);
    };
  }, []);

  if (total <= 0) return null;
  const texto = total > 99 ? "99+" : String(total);
  return (
    <span className={`${estilos.num} ${texto.length === 1 ? estilos.unaCifra : ""}`} aria-label={`${total} mensajes sin leer`}>
      {texto}
    </span>
  );
}

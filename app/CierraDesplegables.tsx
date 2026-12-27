"use client";
import { useEffect } from "react";

// Un desplegable abierto se cierra al pulsar fuera de él.
export default function CierraDesplegables() {
  useEffect(() => {
    const cierra = (e: MouseEvent) => {
      // Las listas flotantes (tipo de lead, etiquetas…) se dibujan fuera, pero son parte de lo que está abierto.
      if ((e.target as Element).closest?.("[data-flotante]")) return;
      document.querySelectorAll<HTMLDetailsElement>("details.mn[open], details.mas2[open], details.capsula[open], details.elegir[open]").forEach((d) => {
        if (!d.contains(e.target as Node)) d.open = false;
      });
    };
    // En fase de captura: se cierra aunque lo pulsado se quede el clic (tarjetas que se arrastran, botones que lo paran).
    document.addEventListener("click", cierra, true);
    return () => document.removeEventListener("click", cierra, true);
  }, []);
  return null;
}

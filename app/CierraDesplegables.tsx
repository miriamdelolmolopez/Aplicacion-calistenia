"use client";
import { useEffect } from "react";

// Un desplegable abierto se cierra al pulsar fuera de él.
export default function CierraDesplegables() {
  useEffect(() => {
    const cierra = (e: MouseEvent) => {
      document.querySelectorAll<HTMLDetailsElement>("details.mn[open], details.mas2[open], details.capsula[open], details.elegir[open]").forEach((d) => {
        if (!d.contains(e.target as Node)) d.open = false;
      });
    };
    document.addEventListener("click", cierra);
    return () => document.removeEventListener("click", cierra);
  }, []);
  return null;
}

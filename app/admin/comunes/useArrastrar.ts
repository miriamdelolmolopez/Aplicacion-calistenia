"use client";

import { useState, useTransition, type DragEvent } from "react";

// Ordenar arrastrando: vale igual en lista y en cuadrícula. Se ve el cambio al momento y después se guarda.
export function useArrastrar<T>(elementos: T[], clave: (e: T) => string, guardar: (claves: string[]) => Promise<{ error?: string }>, alFallar: (error: string) => void) {
  const [orden, setOrden] = useState<{ de: T[]; claves: string[] } | null>(null);
  const [cogido, setCogido] = useState<string | null>(null);
  const [, empezar] = useTransition();
  // Cuando llegan datos nuevos del servidor, mandan ellos.
  const claves = orden?.de === elementos ? orden.claves : null;
  const ordenados = claves ? [...elementos].sort((a, b) => claves.indexOf(clave(a)) - claves.indexOf(clave(b))) : elementos;

  const asa = (k: string) => ({
    draggable: true,
    "data-arrastrable": "",
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", k);
      setCogido(k);
    },
    onDragEnd: () => setCogido(null),
    onDragOver: (e: DragEvent) => {
      if (cogido) e.preventDefault();
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      if (!cogido || cogido === k) return;
      const todas = ordenados.map(clave);
      const destino = todas.indexOf(k);
      todas.splice(todas.indexOf(cogido), 1);
      todas.splice(destino, 0, cogido);
      setOrden({ de: elementos, claves: todas });
      setCogido(null);
      empezar(async () => {
        const r = await guardar(todas);
        if (r.error) {
          setOrden(null);
          alFallar(r.error);
        }
      });
    },
  });

  return { ordenados, asa };
}

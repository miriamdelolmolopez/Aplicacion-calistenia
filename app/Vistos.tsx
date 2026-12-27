"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { marcarVistos } from "./accionVistos";

// Quita el número rojo de la sección que se está mirando.
export default function Vistos({ pendientes }: { pendientes: string[] }) {
  const ruta = usePathname();
  const router = useRouter();
  const seccion = pendientes.find((s) => ruta === s || ruta.startsWith(s + "/"));
  useEffect(() => {
    if (!seccion) return;
    // Un momento, para que se llegue a ver el número antes de quitarlo.
    const t = setTimeout(() => void marcarVistos(seccion).then((habia) => { if (habia) router.refresh(); }), 2500);
    return () => clearTimeout(t);
  }, [seccion, router]);
  return null;
}

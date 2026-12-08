"use client";

import { useEffect } from "react";
import { latido } from "./chat/presencia";

const RUTAS_PUBLICAS = ["/", "/entrar", "/registro", "/recuperar"];

// Avisa cada minuto de que esta persona tiene la app a la vista (para el «En línea» del chat).
// Retrasa el primer latido 4 s y se omite en rutas públicas para no frenar la carga inicial (LCP).
export default function Presencia() {
  useEffect(() => {
    const esPublica = () =>
      RUTAS_PUBLICAS.includes(location.pathname) || location.pathname.startsWith("/legal/");

    const avisar = () => {
      if (document.visibilityState === "visible" && !esPublica()) {
        latido().catch(() => {});
      }
    };
    const inicial = setTimeout(avisar, 4_000);
    const t = setInterval(avisar, 60_000);
    document.addEventListener("visibilitychange", avisar);
    return () => {
      clearTimeout(inicial);
      clearInterval(t);
      document.removeEventListener("visibilitychange", avisar);
    };
  }, []);
  return null;
}

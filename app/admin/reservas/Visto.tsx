"use client";

import { useEffect } from "react";
import { marcarVistos } from "../../accionVistos";

// Ya se han enseñado: en la siguiente pantalla desaparece el número rojo.
export default function Visto() {
  useEffect(() => {
    void marcarVistos("/admin/reservas");
  }, []);
  return null;
}

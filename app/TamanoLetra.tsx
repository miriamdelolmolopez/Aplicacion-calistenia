"use client";

import { useEffect, useState } from "react";

const NIVELES = ["p", "n", "g", "mg"];
const NOMBRES: Record<string, [string, string]> = { p: ["Pequeña", "Small"], n: ["Normal", "Normal"], g: ["Grande", "Large"], mg: ["Muy grande", "Very large"] };

// Cada persona elige su tamaño de letra; se recuerda en ese móvil u ordenador.
export default function TamanoLetra({ en = false }: { en?: boolean }) {
  const [nivel, setNivel] = useState("n");
  useEffect(() => {
    Promise.resolve().then(() => setNivel(document.documentElement.dataset.letra || "n"));
  }, []);
  const cambiar = (paso: number) => {
    const nuevo = NIVELES[Math.min(NIVELES.length - 1, Math.max(0, NIVELES.indexOf(nivel) + paso))];
    setNivel(nuevo);
    document.documentElement.dataset.letra = nuevo;
    document.cookie = `letra=${nuevo};path=/;max-age=31536000;samesite=lax`;
  };
  return (
    <div className="letra">
      <span>{en ? "Text size" : "Tamaño de letra"}: <b>{NOMBRES[nivel]?.[en ? 1 : 0]}</b></span>
      <div>
        <button type="button" onClick={() => cambiar(-1)} disabled={nivel === "p"} aria-label={en ? "Smaller text" : "Letra más pequeña"}>A−</button>
        <button type="button" onClick={() => cambiar(1)} disabled={nivel === "mg"} aria-label={en ? "Bigger text" : "Letra más grande"}>A+</button>
      </div>
    </div>
  );
}

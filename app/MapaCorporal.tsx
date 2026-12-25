"use client";

import Model, { type Muscle } from "react-body-highlighter";
import { MUSCULOS } from "@/lib/ejercicios";
import styles from "./MapaCorporal.module.css";

// Azules de la app, de menos a más trabajado.
const COLORES = ["#cfdcfb", "#a5bcf7", "#7c9df3", "#527ff0", "#2563eb"];
// Versión oscura (ficha del ejercicio): dos azules, el claro para los secundarios y el fuerte para el principal.
const DOS_AZULES = ["#93b4f8", "#2563eb"];

// Cuerpo humano en blanco y negro, de frente y de espalda, con los músculos
// trabajados resaltados en color. La intensidad va de 1 (suave) a 5 (fuerte).
export default function MapaCorporal({
  intensidades,
  etiquetas = { frente: "Frente", espalda: "Espalda" },
  alPulsar,
  oscuro = false,
}: {
  intensidades: Record<string, number>;
  etiquetas?: { frente: string; espalda: string };
  alPulsar?: (musculo: string) => void; // al tocar un músculo resaltado (recibe su clave)
  oscuro?: boolean; // fondo oscuro y solo dos azules: 1 = secundario, 2 = principal
}) {
  const tocar = alPulsar ? (m: { data: { exercises: string[] } }) => alPulsar(m.data.exercises[0]) : undefined;
  const data = MUSCULOS.filter((m) => (intensidades[m.valor] ?? 0) > 0).map((m) => ({
    name: m.valor,
    muscles: [m.lib as Muscle],
    frequency: Math.min(oscuro ? 2 : 5, Math.max(1, Math.round(intensidades[m.valor]))),
  }));

  return (
    <div className={styles.mapa + (oscuro ? " " + styles.oscuro : "")} role="img" aria-label="Mapa de músculos trabajados">
      <figure className={styles.vista}>
        <Model type="anterior" data={data} bodyColor={oscuro ? "#eceef2" : "#f4f4f4"} highlightedColors={oscuro ? DOS_AZULES : COLORES} onClick={tocar} />
        <figcaption>{etiquetas.frente}</figcaption>
      </figure>
      <figure className={styles.vista}>
        <Model type="posterior" data={data} bodyColor={oscuro ? "#eceef2" : "#f4f4f4"} highlightedColors={oscuro ? DOS_AZULES : COLORES} onClick={tocar} />
        <figcaption>{etiquetas.espalda}</figcaption>
      </figure>
    </div>
  );
}

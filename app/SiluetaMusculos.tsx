import { PIEZAS } from "./siluetaPiezas";

// Qué piezas de la silueta corresponden a cada músculo de la app.
const PIEZAS_DE: Record<string, string[]> = {
  trapecio: ["trapecio"], hombro_delantero: ["deltoides"], hombro_trasero: ["deltoides-posterior"], pecho: ["pectoral"],
  biceps: ["biceps"], triceps: ["triceps"], antebrazo: ["antebrazo"], espalda_alta: ["dorsal"], espalda_baja: ["lumbar"],
  abdominales: ["abdominal-superior", "abdominal-medio", "abdominal-inferior"], oblicuos: ["oblicuo", "serrato"], gluteos: ["gluteo"],
  cuadriceps: ["cuadriceps-externo", "cuadriceps-interno"], isquiotibiales: ["isquiotibial-externo", "isquiotibial-interno"], aductores: ["aductor"], gemelos: ["gemelo", "tibial"],
};

// intensidades: 2 = músculo principal (azul fuerte), 1 = secundario (azul claro).
export default function SiluetaMusculos({ intensidades }: { intensidades: Record<string, number> }) {
  const color = new Map<string, string>();
  for (const [mus, n] of Object.entries(intensidades)) for (const p of PIEZAS_DE[mus] ?? []) if (n >= 2 || !color.has(p)) color.set(p, n >= 2 ? "#2563eb" : "#93b4f8");
  return (
    <svg viewBox="0 0 800 940" role="img" aria-label="Mapa de músculos trabajados" style={{ width: "100%", maxWidth: 460, display: "block", margin: "8px auto" }}>
      {PIEZAS.map((p, i) => {
        const comun = { transform: p.t || undefined, stroke: "#2b2b2a", strokeWidth: 2.5, strokeLinejoin: "round" as const, fill: p.m ? (color.get(p.m) ?? "#ffffff") : "#e5e7eb" };
        return p.k === "path" ? <path key={i} {...comun} d={p.d} /> : <ellipse key={i} {...comun} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} />;
      })}
    </svg>
  );
}

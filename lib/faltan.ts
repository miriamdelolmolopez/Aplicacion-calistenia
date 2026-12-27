// Datos del alta que le faltan a quien ya estaba dentro (se pidieron después). Cada uno es una pantalla.
export type Pantalla = "nombre" | "nacimiento" | "sexo" | "movil" | "emergencia" | "lugar" | "conocio";

const DE: Record<Pantalla, string[]> = {
  nombre: ["nombre", "apellidos"],
  nacimiento: ["fecha_nacimiento"],
  sexo: ["sexo"],
  movil: ["telefono"],
  emergencia: ["contacto_emergencia_nombre", "contacto_emergencia_telefono"],
  lugar: ["pais", "provincia", "ciudad"],
  conocio: ["como_conocio"],
};

export const COLUMNAS_ALTA = Object.values(DE).flat().join(", ");

export const queFalta = (p: Record<string, unknown>) => (Object.keys(DE) as Pantalla[]).filter((k) => DE[k].some((c) => !String(p[c] ?? "").trim()));

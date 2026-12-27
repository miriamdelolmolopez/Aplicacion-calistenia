export type Serie = {
  item_id?: string | null; id: string; ejercicio_id: string | null; nombre_ejercicio: string; tipo: string; orden_ejercicio: number; numero: number; descanso_seg: number; nota_objetivo: string | null;
  obj_reps_min: number | null; obj_reps_max: number | null; obj_segundos_min: number | null; obj_segundos_max: number | null; obj_peso_kg: number | null; obj_distancia_m: number | null;
  reps: number | null; segundos: number | null; peso_kg: number | null; distancia_m: number | null; detalle: string | null; completada: boolean;
};
export type Medida = "reps" | "segundos" | "distancia";
export type Extra = "peso" | "asistencia" | "nada";
export type Opciones = Record<string, { m?: Medida; x?: Extra; d?: number }>;
export const medidaDe = (tipo: string): Medida => (tipo === "duracion" ? "segundos" : tipo.startsWith("distancia") ? "distancia" : "reps");
export const rango = (a: number | null, b: number | null) => (a === null ? "" : b && b !== a ? `${a}-${b}` : `${a}`);
export const objetivo = (s: Serie, m: Medida) =>
  m === "reps" ? rango(s.obj_reps_min, s.obj_reps_max) : m === "segundos" ? rango(s.obj_segundos_min, s.obj_segundos_max) : (s.obj_distancia_m?.toString() ?? "");
export function porEjercicio<T extends { orden_ejercicio: number }>(l: T[]): T[][] {
  const m = new Map<number, T[]>();
  for (const s of l) m.set(s.orden_ejercicio, [...(m.get(s.orden_ejercicio) ?? []), s]);
  return [...m.values()];
}

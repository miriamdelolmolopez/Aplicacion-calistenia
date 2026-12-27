// Tipos y cuentas del editor de entrenamiento (sirve en el servidor y en el navegador).
import type { EjercicioEditado, Serie } from "./programa";

export type Item = EjercicioEditado & { alternativas: string[]; video?: string }; // video: solo en esta rutina (sin definir = el del ejercicio)
export type Sesion = { id: string; nombre: string; nota: string; etiquetas: string[]; archivada: boolean; secciones: unknown[]; items: Item[] };
export type Programa = { nombre: string; nota: string; etiquetas: string[]; sesiones: Sesion[] };
export type Cat = { id: string; nombre: string; tipo: string; musculo: string; musculos: string[]; video?: string };

// «45», «1:30» → segundos.
const segundos = (t: string | undefined) => {
  const x = (t ?? "").trim().replace(",", ".");
  const reloj = /^(\d{1,3}):([0-5]\d)$/.exec(x);
  if (reloj) return Number(reloj[1]) * 60 + Number(reloj[2]);
  const n = parseFloat(x);
  return Number.isFinite(n) ? n : 0;
};
const ultimo = (t: string | undefined) => {
  const p = (t ?? "").split("-");
  return p[p.length - 1];
};

// Minutos aproximados: lo que dura cada serie (tiempo, o unos 3 segundos por repetición) más el descanso.
export function minutosDe(items: Pick<Item, "series">[]): number {
  let s = 0;
  for (const it of items) for (const x of it.series as Serie[]) s += (x.tiempo ? segundos(ultimo(x.tiempo)) : Math.min(segundos(ultimo(x.reps)), 100) * 3) + segundos(x.resto);
  return items.length ? Math.max(1, Math.round(s / 60)) : 0;
}

export const fechaCorta = (iso: string) => new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(iso));

export const DIFICULTADES_NUEVAS = [
  { valor: "iniciacion", es: "Iniciación" },
  { valor: "principiante", es: "Principiante" },
  { valor: "intermedio", es: "Intermedio" },
  { valor: "avanzado", es: "Avanzado" },
] as const;
export const nombreDificultad = (v: string | null | undefined) => DIFICULTADES_NUEVAS.find((d) => d.valor === v)?.es ?? "";

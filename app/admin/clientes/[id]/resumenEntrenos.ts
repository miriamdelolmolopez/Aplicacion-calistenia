import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { unPrincipal } from "@/lib/ejercicios";
import { clave } from "@/lib/dia";

// Un resumen por cada entreno terminado; las cuentas por fechas se hacen luego en pantalla.
export type EntrenoResumen = { dia: string; segundos: number; esfuerzo: number | null; pautadas: number; hechas: number; kilos: number; musculos: Record<string, number> };

// Supabase devuelve como mucho 1000 filas cada vez: se pide por tandas.
async function todas<T>(pedir: (desde: number, hasta: number) => PromiseLike<{ data: unknown }>): Promise<T[]> {
  const salida: T[] = [];
  for (let i = 0; ; i += 1000) {
    const tanda = ((await pedir(i, i + 999)).data ?? []) as T[];
    salida.push(...tanda);
    if (tanda.length < 1000) return salida;
  }
}

export async function resumenEntrenos(persona: string): Promise<EntrenoResumen[]> {
  const db = createAdminClient();
  type E = { id: string; empezado_en: string; duracion_seg: number | null; resumen: { esfuerzo?: number } | null };
  const entrenos = await todas<E>((a, b) => db.from("entrenos").select("id, empezado_en, duracion_seg, resumen").eq("user_id", persona).eq("estado", "terminado").order("empezado_en").range(a, b));
  if (!entrenos.length) return [];
  type S = { entreno_id: string; ejercicio_id: string | null; completada: boolean; reps: number | null; peso_kg: number | null };
  const series: S[] = [];
  for (let i = 0; i < entrenos.length; i += 100) {
    const ids = entrenos.slice(i, i + 100).map((e) => e.id);
    series.push(...(await todas<S>((a, b) => db.from("entreno_series").select("entreno_id, ejercicio_id, completada, reps, peso_kg").in("entreno_id", ids).order("id").range(a, b))));
  }
  const ejercicios = [...new Set(series.flatMap((s) => s.ejercicio_id ?? []))];
  const deEjercicio = new Map<string, { musculo: string; rol: string }[]>();
  for (let i = 0; i < ejercicios.length; i += 100) {
    const ids = ejercicios.slice(i, i + 100);
    for (const m of await todas<{ ejercicio_id: string; musculo: string; rol: string }>((a, b) => db.from("ejercicio_musculos").select("ejercicio_id, musculo, rol").in("ejercicio_id", ids).order("ejercicio_id").order("musculo").range(a, b)))
      deEjercicio.set(m.ejercicio_id, [...(deEjercicio.get(m.ejercicio_id) ?? []), m]);
  }
  return entrenos.map((e) => {
    const suyas = series.filter((s) => s.entreno_id === e.id);
    const hechas = suyas.filter((s) => s.completada);
    const musculos: Record<string, number> = {};
    // El músculo principal cuenta la serie entera y los secundarios, media.
    for (const s of hechas) for (const m of unPrincipal(deEjercicio.get(s.ejercicio_id ?? "") ?? [])) musculos[m.musculo] = (musculos[m.musculo] ?? 0) + (m.rol === "principal" ? 1 : 0.5);
    return {
      dia: clave(e.empezado_en), segundos: e.duracion_seg ?? 0, esfuerzo: Number(e.resumen?.esfuerzo) || null,
      pautadas: suyas.length, hechas: hechas.length, kilos: hechas.reduce((a, s) => a + Number(s.peso_kg ?? 0) * (s.reps ?? 0), 0), musculos,
    };
  });
}

// Historial para la ficha: cada sesión hecha y, por ejercicio, cómo le fue cada día.
export type SesionHecha = { id: string; dia: string; nombre: string; rutina: string; minutos: number; pautadas: number; hechas: number; kilos: number; esfuerzo: number | null };
export type MarcaDia = { entreno: string; dia: string; series: number; peso: number; reps: number; segundos: number; metros: number; kilos: number };
export type EjercicioHecho = { nombre: string; dias: MarcaDia[] };

export async function historialDe(persona: string): Promise<{ sesiones: SesionHecha[]; ejercicios: EjercicioHecho[] }> {
  const db = createAdminClient();
  type E = { id: string; nombre_sesion: string; nombre_rutina: string; empezado_en: string; duracion_seg: number | null; resumen: { esfuerzo?: number } | null };
  const entrenos = await todas<E>((a, b) => db.from("entrenos").select("id, nombre_sesion, nombre_rutina, empezado_en, duracion_seg, resumen").eq("user_id", persona).eq("estado", "terminado").order("empezado_en").range(a, b));
  type S = { entreno_id: string; nombre_ejercicio: string; completada: boolean; reps: number | null; segundos: number | null; peso_kg: number | null; distancia_m: number | null };
  const series: S[] = [];
  for (let i = 0; i < entrenos.length; i += 100) {
    const ids = entrenos.slice(i, i + 100).map((e) => e.id);
    series.push(...(await todas<S>((a, b) => db.from("entreno_series").select("entreno_id, nombre_ejercicio, completada, reps, segundos, peso_kg, distancia_m").in("entreno_id", ids).order("id").range(a, b))));
  }
  const kilos = (s: S) => Number(s.peso_kg ?? 0) * (s.reps ?? 0);
  const ejercicios = new Map<string, Map<string, MarcaDia>>();
  const sesiones = entrenos.map((e) => {
    const suyas = series.filter((s) => s.entreno_id === e.id);
    const hechas = suyas.filter((s) => s.completada);
    const dia = clave(e.empezado_en);
    for (const s of hechas) {
      const dias = ejercicios.get(s.nombre_ejercicio) ?? new Map<string, MarcaDia>();
      const m = dias.get(e.id) ?? { entreno: e.id, dia, series: 0, peso: 0, reps: 0, segundos: 0, metros: 0, kilos: 0 };
      dias.set(e.id, { ...m, series: m.series + 1, peso: Math.max(m.peso, Number(s.peso_kg ?? 0)), reps: Math.max(m.reps, s.reps ?? 0), segundos: Math.max(m.segundos, s.segundos ?? 0), metros: Math.max(m.metros, s.distancia_m ?? 0), kilos: m.kilos + kilos(s) });
      ejercicios.set(s.nombre_ejercicio, dias);
    }
    return { id: e.id, dia, nombre: e.nombre_sesion, rutina: e.nombre_rutina, minutos: Math.round((e.duracion_seg ?? 0) / 60), pautadas: suyas.length, hechas: hechas.length, kilos: hechas.reduce((a, s) => a + kilos(s), 0), esfuerzo: Number(e.resumen?.esfuerzo) || null };
  });
  return { sesiones, ejercicios: [...ejercicios].map(([nombre, dias]) => ({ nombre, dias: [...dias.values()] })) };
}

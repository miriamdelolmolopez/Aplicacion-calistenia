import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { columnasDe, limpiarSeries, seriesDe, type Objetivos, type Serie } from "@/lib/programa";
import { nombreMusculo } from "@/lib/ejercicios";
import { videosDe } from "@/lib/videosEjercicio";
import type { Cat, Item, Programa, Sesion } from "@/lib/entrenamiento";

type Fila = Objetivos & { id: string; ejercicio_id: string; orden: number; nota: string | null; grupo: number | null; seccion: string | null; columnas: string[] | null; series_detalle: Serie[] | null; alternativas: string[] | null; video_url: string | null };
type SesionFila = { id: string; nombre: string; nota: string | null; orden: number; archivada: boolean; secciones: unknown[] | null; etiquetas: string[] | null; rutina_items: Fila[] };

export function aSesion(s: SesionFila, tipoDe: Map<string, string>): Sesion {
  const filas = [...s.rutina_items].sort((a, b) => a.orden - b.orden);
  return {
    id: s.id, nombre: s.nombre, nota: s.nota ?? "", etiquetas: s.etiquetas ?? [], archivada: s.archivada, secciones: s.secciones ?? [],
    items: filas.map((i, k): Item => {
      const series = i.series_detalle?.length === i.series ? i.series_detalle : limpiarSeries(seriesDe(i));
      const columnas = i.columnas?.length ? [...i.columnas] : columnasDe(tipoDe.get(i.ejercicio_id));
      if (!i.columnas?.length) for (const [col, v] of Object.entries(series[0] ?? {})) { const h = columnas.indexOf(""); if (v && !columnas.includes(col) && h >= 0) columnas[h] = col; }
      while (columnas.length < 4) columnas.push("");
      return { id: i.id, ejercicio_id: i.ejercicio_id, seccion: i.seccion, unido: i.grupo !== null && filas[k - 1]?.grupo === i.grupo, nota: i.nota ?? "", columnas: columnas.slice(0, 4), series, descanso_seg: i.descanso_seg, alternativas: i.alternativas ?? [], video: i.video_url ?? undefined };
    }),
  };
}

const SELECT_SESIONES = "id, nombre, nota, orden, archivada, secciones, etiquetas, rutina_items(id, ejercicio_id, orden, series, reps_min, reps_max, segundos_min, segundos_max, peso_kg, distancia_m, descanso_seg, nota, grupo, seccion, columnas, series_detalle, alternativas, video_url)";

export async function catalogo(db: SupabaseClient): Promise<Cat[]> {
  const { data } = await db.from("ejercicios").select("id, nombre, tipo, video_url, videos, ejercicio_musculos(musculo, rol)").eq("activo", true).order("nombre").limit(3000);
  return ((data ?? []) as unknown as { id: string; nombre: string; tipo: string; video_url: string | null; videos: unknown; ejercicio_musculos: { musculo: string; rol: string }[] }[]).map((e) => {
    const p = e.ejercicio_musculos.find((m) => m.rol === "principal")?.musculo;
    return { id: e.id, nombre: e.nombre, tipo: e.tipo, musculo: p ? nombreMusculo(p) : "", musculos: e.ejercicio_musculos.map((m) => m.musculo), video: videosDe(e)[0]?.url };
  });
}

export async function etiquetasConocidas(db: SupabaseClient): Promise<string[]> {
  const [{ data: a }, { data: b }] = await Promise.all([db.from("rutinas").select("etiquetas").limit(2000), db.from("rutina_sesiones").select("etiquetas").limit(5000)]);
  return [...new Set([...(a ?? []), ...(b ?? [])].flatMap((x) => (x.etiquetas as string[] | null) ?? []))].sort((x, y) => x.localeCompare(y, "es"));
}

export async function cargarPrograma(db: SupabaseClient, id: string) {
  const { data: r } = await db.from("rutinas").select(`id, nombre, nota, etiquetas, estado, user_id, clase, rutina_sesiones(${SELECT_SESIONES})`).eq("id", id).maybeSingle();
  if (!r) return null;
  const { data: tipos } = await db.from("ejercicios").select("id, tipo").limit(3000);
  const tipoDe = new Map((tipos ?? []).map((t) => [t.id as string, t.tipo as string]));
  const sesiones = (r.rutina_sesiones as unknown as SesionFila[]).sort((a, b) => a.orden - b.orden).map((s) => aSesion(s, tipoDe));
  const programa: Programa = { nombre: r.nombre, nota: r.nota ?? "", etiquetas: r.etiquetas ?? [], sesiones };
  return { rutina: { id: r.id as string, estado: r.estado as string, user_id: r.user_id as string | null, clase: r.clase as string }, programa };
}

// Una sesión de la biblioteca, lista para copiarla dentro de una rutina.
export async function sesionDeBiblioteca(db: SupabaseClient, rutinaId: string): Promise<Sesion | null> {
  const c = await cargarPrograma(db, rutinaId);
  if (!c || c.rutina.clase !== "entrenamiento" || c.rutina.user_id) return null;
  return c.programa.sesiones[0] ?? null;
}

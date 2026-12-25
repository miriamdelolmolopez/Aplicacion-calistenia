// Editor de programas: columnas de la tabla de series y su paso a los campos que usa el resto de la app
// (series, repeticiones, segundos, peso, distancia y descanso de cada ejercicio).

export const COLUMNAS = [
  { valor: "tiempo", texto: "Duración", ejemplo: "30 o 1:30" },
  { valor: "reps", texto: "Repeticiones", ejemplo: "8-12" },
  { valor: "distancia", texto: "Distancia (m)", ejemplo: "100" },
  { valor: "peso", texto: "Peso (kg)", ejemplo: "10" },
  { valor: "ayuda", texto: "Ayuda", ejemplo: "banda", oculta: true },
  { valor: "rir", texto: "RIR", ejemplo: "2" },
  { valor: "asistencia", texto: "Asistencia (kg)", ejemplo: "15" },
  { valor: "rpe", texto: "RPE", ejemplo: "8" },
  { valor: "rpm", texto: "RPM", ejemplo: "90", oculta: true },
  { valor: "resto", texto: "Descanso (s)", ejemplo: "60" },
  // Ya no se ofrecen; se quedan para lo que se guardó antes.
  { valor: "tempo", texto: "Tempo", ejemplo: "3-1-1", oculta: true },
  { valor: "opcional", texto: "Opcional", ejemplo: "", oculta: true },
] as const;

export type Columna = (typeof COLUMNAS)[number]["valor"];
export type Serie = Partial<Record<Columna, string>>;

export type Objetivos = {
  series: number;
  reps_min: number | null;
  reps_max: number | null;
  segundos_min: number | null;
  segundos_max: number | null;
  peso_kg: number | null;
  distancia_m: number | null;
  descanso_seg: number;
};

export const MAX_SERIES = 20;
const CODIGOS = new Set<string>(COLUMNAS.map((c) => c.valor));

export const textoColumna = (valor: string) => COLUMNAS.find((c) => c.valor === valor)?.texto ?? valor;

// Las cuatro columnas con las que nace un ejercicio según su tipo. «» = columna sin usar.
export function columnasDe(tipo: string | undefined): string[] {
  if (tipo === "duracion") return ["tiempo", "resto", "", ""];
  if (tipo?.startsWith("distancia")) return ["distancia", "tiempo", "resto", ""];
  return ["reps", "peso", "resto", ""];
}

export function serieNueva(tipo: string | undefined): Serie {
  if (tipo === "duracion") return { tiempo: "30", resto: "60" };
  if (tipo?.startsWith("distancia")) return { distancia: "100", resto: "60" };
  return { reps: "10", resto: "60" };
}

// Las filas de un ejercicio que todavía no tiene el detalle por serie.
export function seriesDe(o: Objetivos): Serie[] {
  const rango = (min: number | null, max: number | null) => (min === null ? "" : max && max !== min ? `${min}-${max}` : `${min}`);
  const fila: Serie = {
    reps: rango(o.reps_min, o.reps_max),
    tiempo: rango(o.segundos_min, o.segundos_max),
    peso: o.peso_kg === null ? "" : String(o.peso_kg),
    distancia: o.distancia_m === null ? "" : String(o.distancia_m),
    resto: String(o.descanso_seg),
  };
  return Array.from({ length: o.series }, () => ({ ...fila }));
}

// Quita lo vacío y lo que no es una columna.
export function limpiarSeries(series: Serie[]): Serie[] {
  return series.map((s) => Object.fromEntries(Object.entries(s).filter(([k, v]) => CODIGOS.has(k) && String(v ?? "").trim()).map(([k, v]) => [k, String(v).trim().slice(0, 20)])) as Serie);
}

// «45», «1:30» → segundos. «8-12» → [8, 12].
function numero(texto: string): number {
  const t = texto.trim().replace(",", ".");
  const reloj = /^(\d{1,3}):([0-5]\d)$/.exec(t);
  if (reloj) return Number(reloj[1]) * 60 + Number(reloj[2]);
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

// Calcula los campos de siempre a partir de las series. Devuelve un texto si algún número no vale.
export function objetivosDe(series: Serie[], descansoAnterior: number): Objetivos | string {
  if (series.length < 1 || series.length > MAX_SERIES) return `Tiene que haber entre 1 y ${MAX_SERIES} series.`;

  const juntar = (col: Columna, min: number, max: number, entero: boolean): number[] | string => {
    const todos: number[] = [];
    for (const s of series) {
      const texto = (s[col] ?? "").trim();
      if (!texto) continue;
      // Las repeticiones y el tiempo admiten un rango («8-12»).
      for (const parte of texto.split("-")) {
        const n = numero(parte);
        if (!(n >= min && n <= max) || (entero && !Number.isInteger(n))) return `«${texto}» no vale en ${textoColumna(col)}.`;
        todos.push(n);
      }
    }
    return todos;
  };

  const reps = juntar("reps", 1, 500, true);
  if (typeof reps === "string") return reps;
  const seg = juntar("tiempo", 1, 7200, true);
  if (typeof seg === "string") return seg;
  const peso = juntar("peso", 0, 500, false);
  if (typeof peso === "string") return peso;
  const dist = juntar("distancia", 1, 100000, true);
  if (typeof dist === "string") return dist;
  const resto = juntar("resto", 0, 900, true);
  if (typeof resto === "string") return resto;

  const min = (a: number[]) => (a.length ? Math.min(...a) : null);
  const max = (a: number[]) => (a.length && Math.max(...a) !== Math.min(...a) ? Math.max(...a) : null);
  return {
    series: series.length,
    reps_min: min(reps),
    reps_max: max(reps),
    segundos_min: min(seg),
    segundos_max: max(seg),
    peso_kg: peso.length ? peso[0] : null,
    distancia_m: dist.length ? dist[0] : null,
    descanso_seg: resto.length ? resto[resto.length - 1] : descansoAnterior,
  };
}

// Una línea por serie, solo cuando hay algo que el resumen «3 × 10» no cuenta (series distintas, tempo, RPE…).
export function lineasDeSeries(series: Serie[] | null | undefined, ingles = false): string[] {
  if (!series?.length) return [];
  const extra = series.some((s) => s.tempo || s.rpe || s.rpm || s.rir || s.opcional || s.ayuda || s.asistencia);
  const distintas = series.some((s) => JSON.stringify(s) !== JSON.stringify(series[0]));
  if (!extra && !distintas) return [];
  return series.map((s, n) => {
    const partes = [
      s.reps && `${s.reps} ${ingles ? "reps" : "rep."}`,
      s.tiempo && `${s.tiempo}${s.tiempo.includes(":") ? "" : " s"}`,
      s.peso && `${s.peso} kg`,
      s.distancia && `${s.distancia} m`,
      s.resto && `${ingles ? "rest" : "descanso"} ${s.resto} s`,
      s.ayuda && `${ingles ? "help" : "ayuda"}: ${s.ayuda}`,
      s.asistencia && `${ingles ? "assist" : "asistencia"} ${s.asistencia} kg`,
      s.tempo && `tempo ${s.tempo}`,
      s.rpe && `RPE ${s.rpe}`,
      s.rpm && `${s.rpm} RPM`,
      s.rir && `RIR ${s.rir}`,
      s.opcional && (ingles ? "optional" : "opcional"),
    ].filter(Boolean);
    return `${n + 1}. ${partes.join(" · ") || "—"}`;
  });
}

// ---------- Lo que se edita en pantalla ----------

export type EjercicioEditado = {
  id: string;
  ejercicio_id: string;
  seccion: string | null;
  unido: boolean; // en superserie con el de arriba
  nota: string;
  columnas: string[];
  series: Serie[];
  descanso_seg: number;
};

export type Seccion = { id: string; nombre: string; nota: string; tipo?: string };

export const TIPOS_SECCION = [
  { valor: "regular", texto: "Regular", en: "Regular" },
  { valor: "intervalo", texto: "Intervalo", en: "Interval" },
  { valor: "amrap", texto: "AMRAP", en: "AMRAP" },
  { valor: "circuito", texto: "Circuito", en: "Circuit" },
] as const;

export const textoTipoSeccion = (valor: string | undefined, ingles = false) => {
  const t = TIPOS_SECCION.find((x) => x.valor === valor) ?? TIPOS_SECCION[0];
  return ingles ? t.en : t.texto;
};

// Qué es cada rutina sin cliente: un programa, o algo de la biblioteca para reutilizar.
export type Clase = "programa" | "entrenamiento" | "seccion";

export type EntrenoEditado = {
  id: string;
  nombre: string;
  nota: string;
  archivada: boolean;
  foto_url: string | null;
  secciones: Seccion[];
  items: EjercicioEditado[];
};

export type ProgramaEditado = { nombre: string; nota: string; entrenos: EntrenoEditado[] };

// Copia de un entrenamiento con identificadores nuevos (para duplicar o traer de la biblioteca).
export function copiarEntreno(original: EntrenoEditado, nombre: string): EntrenoEditado {
  const secciones = new Map(original.secciones.map((s) => [s.id, crypto.randomUUID() as string]));
  return {
    ...original,
    id: crypto.randomUUID(),
    nombre: nombre.slice(0, 80),
    foto_url: null,
    secciones: original.secciones.map((s) => ({ ...s, id: secciones.get(s.id)! })),
    items: original.items.map((i) => ({ ...i, id: crypto.randomUUID(), seccion: i.seccion ? (secciones.get(i.seccion) ?? null) : null })),
  };
}

// Orden en el que se hacen: primero los ejercicios sueltos y después sección por sección.
export function enOrden(e: Pick<EntrenoEditado, "items" | "secciones">): EjercicioEditado[] {
  const ids = new Set(e.secciones.map((s) => s.id));
  return [...e.items.filter((i) => !i.seccion || !ids.has(i.seccion)), ...e.secciones.flatMap((s) => e.items.filter((i) => i.seccion === s.id))];
}

type ItemGuardado = Objetivos & { id: string; ejercicio_id: string; nota: string | null; grupo: number | null };
export type DetalleItem = { id: string; seccion: string | null; columnas: string[] | null; series_detalle: Serie[] | null };
type SesionGuardada = { id: string; nombre: string; nota: string | null; archivada: boolean; foto_url: string | null; items: ItemGuardado[] };

export function aEntreno(s: SesionGuardada, secciones: Seccion[], detalle: Map<string, DetalleItem>, tipoDe: Map<string, string>): EntrenoEditado {
  return {
    id: s.id,
    nombre: s.nombre,
    nota: s.nota ?? "",
    archivada: s.archivada,
    foto_url: s.foto_url,
    secciones,
    items: s.items.map((i, k) => {
      const d = detalle.get(i.id);
      // Sin detalle por serie (rutinas de antes, o copiadas por otro lado) se monta con los números de siempre.
      const series = d?.series_detalle?.length === i.series ? d.series_detalle : limpiarSeries(seriesDe(i));
      let columnas = d?.columnas;
      if (!columnas?.length) {
        columnas = columnasDe(tipoDe.get(i.ejercicio_id));
        for (const [col, valor] of Object.entries(series[0] ?? {})) {
          const hueco = columnas.indexOf("");
          if (valor && !columnas.includes(col) && hueco >= 0) columnas[hueco] = col;
        }
      }
      return {
        id: i.id,
        ejercicio_id: i.ejercicio_id,
        seccion: d?.seccion ?? null,
        unido: i.grupo !== null && s.items[k - 1]?.grupo === i.grupo,
        nota: i.nota ?? "",
        columnas,
        series,
        descanso_seg: i.descanso_seg,
      };
    }),
  };
}

// Algo de la biblioteca listo para meter en un programa.
export type DeBiblioteca = { id: string; nombre: string; entreno: EntrenoEditado };

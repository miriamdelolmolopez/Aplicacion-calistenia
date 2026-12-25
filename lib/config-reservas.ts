// Ajustes de comportamiento de una clase. Cada tipo de reserva tiene los suyos; cada clase puede cambiarlos.
export const CLAVES_RES = ["plazas", "plazas_prueba", "reserva_dias_max", "apertura_dia", "apertura_min", "cierre_min", "cancelacion_horas", "espera_activa", "espera_auto", "espera_minutos", "espera_hasta_horas", "minimo_personas", "minimo_horas"] as const;
export type ClaveRes = (typeof CLAVES_RES)[number];
export type AjustesRes = Partial<Record<ClaveRes, number | null>>;
export type Resueltos = Record<ClaveRes, number | null>;

export const POR_DEFECTO: Resueltos = {
  plazas: 10, plazas_prueba: 0, reserva_dias_max: 14, apertura_dia: null, apertura_min: null, cierre_min: 0, cancelacion_horas: 12,
  espera_activa: 1, espera_auto: 0, espera_minutos: 30, espera_hasta_horas: 2, minimo_personas: 0, minimo_horas: null,
};

type FilaTipo = Record<string, unknown>;
const num = (x: unknown) => (x == null || x === "" ? null : Number(x));

// Los ajustes de un tipo de reserva, con los valores por defecto donde falten.
export function deTipo(t: FilaTipo | null | undefined): Resueltos {
  const r = { ...POR_DEFECTO };
  if (!t) return r;
  const v: AjustesRes = {
    plazas: num(t.plazas_max), plazas_prueba: num(t.plazas_prueba), reserva_dias_max: num(t.reserva_dias_max), apertura_dia: num(t.apertura_dia), apertura_min: num(t.apertura_min),
    cierre_min: num(t.cierre_min), cancelacion_horas: num(t.cancelacion_horas), espera_activa: t.lista_espera == null ? null : t.lista_espera ? 1 : 0,
    espera_auto: t.espera_auto == null ? null : t.espera_auto ? 1 : 0, espera_minutos: num(t.espera_minutos), espera_hasta_horas: num(t.espera_hasta_horas),
    minimo_personas: num(t.minimo_alumnos), minimo_horas: num(t.minimo_horas),
  };
  for (const k of CLAVES_RES) if (v[k] != null) r[k] = v[k] as number;
  else if (k === "apertura_dia" || k === "apertura_min" || k === "minimo_horas") r[k] = null;
  return r;
}

// Los ajustes de una clase: los suyos si los tiene; si no, los de su tipo de reserva.
export function deClase(sesion: AjustesRes | null | undefined, tipo: FilaTipo | null | undefined): Resueltos {
  const base = deTipo(tipo);
  if (!sesion) return base;
  for (const k of CLAVES_RES) if (sesion[k] != null) base[k] = sesion[k] as number;
  return base;
}

// Lo que se escribió en el formulario: vacío = sin valor (en una clase, «como su tipo de reserva»).
export function leerAjustes(f: FormData): Resueltos {
  const r = {} as Resueltos;
  for (const k of CLAVES_RES) {
    const x = String(f.get(k) ?? "").trim();
    let n = x !== "" && Number.isFinite(Number(x)) ? Number(x) : null;
    const base = TIEMPO[k];
    if (n != null && base) n = (n * SEG[String(f.get(k + "_u") ?? base)]) / SEG[base];
    r[k] = n == null ? null : Math.max(0, Math.min(100000, Math.ceil(n - 1e-9)));
  }
  const h = String(f.get("apertura_hora") ?? "");
  if (/^\d{2}:\d{2}$/.test(h)) r.apertura_min = Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
  if (r.apertura_dia != null && (r.apertura_dia < 1 || r.apertura_dia > 7)) r.apertura_dia = null;
  if (r.apertura_dia == null) r.apertura_min = null;
  return r;
}

// Ajustes que son un tiempo: en qué unidad se guardan. En pantalla se escriben con número y unidad.
export const TIEMPO: Partial<Record<ClaveRes, "m" | "h" | "d">> = { reserva_dias_max: "d", cierre_min: "m", cancelacion_horas: "h", espera_minutos: "m", espera_hasta_horas: "h", minimo_horas: "h" };
const SEG: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };
export const UNIDADES: [string, string][] = [["s", "segundos"], ["m", "minutos"], ["h", "horas"], ["d", "días"]];

// Un valor guardado, con la unidad más cómoda para leerlo (por ejemplo 1440 minutos = 1 día).
export function aTiempo(k: ClaveRes, v: number | null | undefined): [number | "", string] {
  const base = TIEMPO[k] ?? "m";
  if (v == null) return ["", base];
  const seg = v * SEG[base];
  for (const u of ["d", "h", "m"]) if (seg >= SEG[u] && seg % SEG[u] === 0 && SEG[u] >= SEG[base]) return [seg / SEG[u], u];
  return [v, base];
}

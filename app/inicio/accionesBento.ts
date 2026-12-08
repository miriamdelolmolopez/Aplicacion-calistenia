"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { informeAtletasVarios, type Rango } from "@/lib/informes";
import { createAdminClient } from "@/lib/supabase/admin";
import { obtenerFotos } from "../perfil/acciones";
import { obtenerAvisosInicio, obtenerResumenAdmin, type AvisosInicio, type ResumenAdmin } from "./accionesAdmin";

// Datos para el Inicio de la administradora: gráficas mes a mes, calendario de cumpleaños y tareas de hoy.
export type ParSerie = { d: number[]; p: number[] }; // d = últimos 12 meses, p = esos mismos meses un año antes

export type SeriesBento = {
  meses: string[]; // «dic 2025», «ene 2026»…
  cobrado: ParSerie; // euros
  medio: ParSerie; // euros por pago
  altas: ParSerie; // alumnos/as nuevas (igual que en Informes)
  perdidas: ParSerie; // alumnos/as perdidas (igual que en Informes)
  retencion: ParSerie; // % de las que seguían al acabar el mes (igual que en Informes)
  formularios: ParSerie; // formularios recibidos (leads que llegan por una landing)
  cumples: { id: string; nombre: string; dia: number; mes: number; anio: number }[]; // todos los cumpleaños (mes 1-12, anio = año de nacimiento)
};

const ZONA = "Europe/Madrid";

// Primer instante (UTC) de un mes, a las 00:00 en hora de Madrid. «mes» puede salirse de 0-11 (se ajusta solo).
function inicioMes(año: number, mes: number): Date {
  const base = new Date(Date.UTC(año, mes, 1));
  for (const horas of [2, 1]) {
    const candidato = new Date(base.getTime() - horas * 3600 * 1000);
    const partes = new Intl.DateTimeFormat("en-GB", { timeZone: ZONA, day: "2-digit", hour: "2-digit", hour12: false }).formatToParts(candidato);
    const dia = partes.find((p) => p.type === "day")?.value;
    const hora = partes.find((p) => p.type === "hour")?.value;
    if (dia === "01" && (hora === "00" || hora === "24")) return candidato;
  }
  return base;
}

// Primer y último día de un mes como AAAA-MM-DD (para pedirle los datos a Informes).
function rangoDeMes(año: number, mes: number): Rango {
  const a = new Date(Date.UTC(año, mes, 1));
  const z = new Date(Date.UTC(año, mes + 1, 0));
  const f = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  return { desde: f(a), hasta: f(z) };
}

export async function obtenerSeriesBento(): Promise<SeriesBento> {
  const { user } = await requireAdmin();
  const admin = createAdminClient();

  const ahora = new Date();
  const partes = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit" }).formatToParts(ahora);
  const año = Number(partes.find((p) => p.type === "year")?.value);
  const mes = Number(partes.find((p) => p.type === "month")?.value) - 1;

  // Los 12 últimos meses y los mismos de un año antes: primero los de este año, luego los del año anterior.
  const rangos: Rango[] = [];
  for (let i = 11; i >= 0; i--) rangos.push(rangoDeMes(año, mes - i));
  for (let i = 11; i >= 0; i--) rangos.push(rangoDeMes(año, mes - i - 12));

  const [informes, { data: personasDatos }, { data: pagosDatos }, { data: leadsDatos }] = await Promise.all([
    informeAtletasVarios(rangos),
    admin.from("profiles").select("id, nombre, apellidos, rol, fecha_nacimiento, avisar_cumple"),
    admin.from("pagos").select("importe_centimos, estado, pagado_en, creado_en").eq("estado", "pagado"),
    admin.from("leads").select("llegada_en").eq("entrenador_id", user.id).eq("manual", false),
  ]);

  const pagos = ((pagosDatos ?? []) as { importe_centimos: number; pagado_en: string | null; creado_en: string }[]).map((p) => ({
    t: new Date(p.pagado_en ?? p.creado_en).getTime(),
    c: p.importe_centimos,
  }));
  const formulariosT = ((leadsDatos ?? []) as { llegada_en: string }[]).map((l) => new Date(l.llegada_en).getTime());

  const dinero = (m: number) => {
    const s = inicioMes(año, m).getTime();
    const e = inicioMes(año, m + 1).getTime();
    const delMes = pagos.filter((p) => p.t >= s && p.t < e);
    const cobrado = delMes.reduce((a, p) => a + p.c, 0) / 100;
    return { cobrado, medio: delMes.length > 0 ? cobrado / delMes.length : 0, formularios: formulariosT.filter((t) => t >= s && t < e).length };
  };

  const vacio = (): ParSerie => ({ d: [], p: [] });
  const series = { cobrado: vacio(), medio: vacio(), altas: vacio(), perdidas: vacio(), retencion: vacio(), formularios: vacio() };
  const meses: string[] = [];
  const poner = (m: number, i: number, lado: "d" | "p") => {
    const d = dinero(m);
    const inf = informes[i];
    series.cobrado[lado].push(Math.round(d.cobrado * 100) / 100);
    series.medio[lado].push(Math.round(d.medio * 100) / 100);
    series.formularios[lado].push(d.formularios);
    series.altas[lado].push(inf.nuevos.length);
    series.perdidas[lado].push(inf.perdidas.length);
    series.retencion[lado].push(inf.retencion && inf.retencion.base > 0 ? Math.round((inf.retencion.siguen / inf.retencion.base) * 100) : 0);
  };
  for (let k = 0; k < 12; k++) {
    const m = mes - (11 - k);
    poner(m, k, "d");
    poner(m - 12, 12 + k, "p");
    const f = new Date(Date.UTC(año, m, 1));
    meses.push(`${new Intl.DateTimeFormat("es-ES", { month: "short", timeZone: "UTC" }).format(f).replace(".", "").slice(0, 3)} ${f.getUTCFullYear()}`);
  }

  type Persona = { id: string; nombre: string | null; apellidos: string | null; rol: string | null; fecha_nacimiento: string | null; avisar_cumple: boolean | null };
  const cumples = ((personasDatos ?? []) as Persona[])
    .filter((p) => p.rol === "alumno" && p.avisar_cumple && p.fecha_nacimiento)
    .map((p) => {
      const [a, m, d] = (p.fecha_nacimiento as string).split("-").map(Number);
      return { id: p.id, nombre: [p.nombre, p.apellidos].filter(Boolean).join(" ") || "Sin nombre", dia: d, mes: m, anio: a };
    })
    .filter((c) => c.dia > 0 && c.mes > 0)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  return { meses, ...series, cumples };
}

// ---------- Cifras de un periodo elegido en el calendario ----------
export type CifrasPeriodo = { cobrado: number; altas: number; perdidas: number; retencion: number };

// Las cuatro cifras de Inicio entre dos fechas (incluidas) y las del periodo igual de largo justo anterior.
export async function obtenerCifrasPeriodo(desde: string, hasta: string): Promise<{ actual: CifrasPeriodo; anterior: CifrasPeriodo } | null> {
  await requireAdmin();
  const DIA = /^\d{4}-\d{2}-\d{2}$/;
  if (!DIA.test(desde) || !DIA.test(hasta) || desde > hasta) return null;
  const mover = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const largo = Math.round((Date.parse(`${hasta}T12:00:00Z`) - Date.parse(`${desde}T12:00:00Z`)) / 86_400_000) + 1;
  if (largo > 1100) return null;
  const antes: Rango = { desde: mover(desde, -largo), hasta: mover(desde, -1) };
  const rangos: Rango[] = [{ desde, hasta }, antes];
  const [informes, { data: pagosDatos }] = await Promise.all([informeAtletasVarios(rangos), createAdminClient().from("pagos").select("importe_centimos, estado, pagado_en, creado_en").eq("estado", "pagado")]);
  const pagos = ((pagosDatos ?? []) as { importe_centimos: number; pagado_en: string | null; creado_en: string }[]).map((p) => ({ dia: new Date(p.pagado_en ?? p.creado_en).toLocaleDateString("en-CA", { timeZone: ZONA }), c: p.importe_centimos }));
  const cifras = (r: Rango, i: number): CifrasPeriodo => {
    const inf = informes[i];
    return {
      cobrado: pagos.filter((p) => p.dia >= r.desde && p.dia <= r.hasta).reduce((t, p) => t + p.c, 0) / 100,
      altas: inf.nuevos.length,
      perdidas: inf.perdidas.length,
      retencion: inf.retencion && inf.retencion.base > 0 ? Math.round((inf.retencion.siguen / inf.retencion.base) * 100) : 0,
    };
  };
  return { actual: cifras(rangos[0], 0), anterior: cifras(rangos[1], 1) };
}

// ---------- Tareas ----------
// Las tareas que dejan las automatizaciones («escribe a Ana…»). Las de hoy salen primero; las de días anteriores, aparte, como atrasadas.
export type TareaInicio = { id: string; texto: string; userId: string; nombre: string; creadoEn: string };

const diaMadrid = (iso: string | Date) => new Date(iso).toLocaleDateString("en-CA", { timeZone: ZONA });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function obtenerTareasInicio(): Promise<{ hoy: TareaInicio[]; atrasadas: TareaInicio[] }> {
  await requireAdmin();
  const { data } = await createAdminClient()
    .from("reglas_tareas")
    .select("id, texto, creado_en, user_id, profiles(nombre, apellidos, email)")
    .eq("estado", "pendiente")
    .order("creado_en");
  type Fila = { id: string; texto: string; creado_en: string; user_id: string; profiles: { nombre: string | null; apellidos: string | null; email: string | null } | null };
  const hoyClave = diaMadrid(new Date());
  const hoy: TareaInicio[] = [];
  const atrasadas: TareaInicio[] = [];
  for (const f of (data ?? []) as unknown as Fila[]) {
    const p = f.profiles;
    const t = { id: f.id, texto: f.texto, userId: f.user_id, nombre: (p && ([p.nombre, p.apellidos].filter(Boolean).join(" ") || p.email)) || "(sin nombre)", creadoEn: f.creado_en };
    (diaMadrid(f.creado_en) >= hoyClave ? hoy : atrasadas).push(t);
  }
  atrasadas.reverse(); // las más recientes primero
  return { hoy, atrasadas };
}

// Marca una tarea como hecha (o la vuelve a dejar pendiente). Es la misma lista que la de Automatizaciones, así que allí también cambia.
export async function cambiarTareaInicio(id: string, hecha: boolean): Promise<boolean> {
  await requireAdmin("automatizaciones");
  if (!UUID.test(id)) return false;
  const { error } = await createAdminClient().from("reglas_tareas").update({ estado: hecha ? "hecha" : "pendiente" }).eq("id", id);
  revalidatePath("/admin/automatizaciones");
  return !error;
}

export type DatosInicioBento = {
  resumen: ResumenAdmin;
  series: SeriesBento;
  avisos: AvisosInicio | null;
  tareas: { hoy: TareaInicio[]; atrasadas: TareaInicio[] };
  fotos: Record<string, string>;
};

// Carga todo el panel de Inicio en UNA sola Server Action ejecutando las 4 consultas en paralelo real en servidor
// (evita la cola secuencial de Server Actions del cliente en Next.js).
export async function obtenerTodoInicioBento(): Promise<DatosInicioBento> {
  await requireAdmin();
  const [resumen, series, avisos, tareas] = await Promise.all([
    obtenerResumenAdmin(),
    obtenerSeriesBento(),
    obtenerAvisosInicio().catch(() => null),
    obtenerTareasInicio().catch(() => ({ hoy: [] as TareaInicio[], atrasadas: [] as TareaInicio[] })),
  ]);

  const ids = [...new Set([...(avisos?.caducan.map((b) => b.userId) ?? []), ...series.cumples.map((c) => c.id)])];
  const fotos = ids.length > 0 ? await obtenerFotos(ids).catch(() => ({})) : {};

  return { resumen, series, avisos, tareas, fotos };
}

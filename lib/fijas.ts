import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { hoy } from "@/lib/dia";

type Db = ReturnType<typeof createAdminClient>;
export type Hueco = { v: string; t: string };
const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

// La plantilla publicada en unas fechas que incluyen hoy.
async function plantillaActual(db: Db) {
  const { data } = await db.from("publicaciones_horario").select("plantilla_id").lte("desde", hoy()).gte("hasta", hoy()).order("creado_en", { ascending: false }).limit(1);
  return (data?.[0]?.plantilla_id as string | undefined) ?? null;
}

// Los fijos en vigor son los de la plantilla actual.
export async function sincronizarFijas(db: Db, plantilla: string) {
  if ((await plantillaActual(db)) !== plantilla) {
    await db.rpc("reservar_fijas"); // puede ser una plantilla publicada para más adelante
    return;
  }
  const { data: filas } = await db.from("plantilla_fijas").select("user_id, tipo_id, dia_semana, hora").eq("plantilla_id", plantilla);
  await db.from("plazas_fijas").delete().not("id", "is", null);
  if (filas?.length) await db.from("plazas_fijas").insert(filas);
  await db.rpc("reservar_fijas");
}

async function clasesDePlantilla(db: Db, plantilla: string) {
  const { data } = await db.from("plantilla_clases").select("tipo_id, dia_semana, hora, plazas, tipos_clase(nombre, plazas_max)").eq("plantilla_id", plantilla).order("dia_semana").order("hora");
  return (data ?? []) as unknown as { tipo_id: string; dia_semana: number; hora: string; plazas: number | null; tipos_clase: { nombre: string; plazas_max: number | null } | null }[];
}

// Los días y horas que se le pueden dar a alguien con plaza fija.
export async function huecosFijos(): Promise<Hueco[]> {
  const db = createAdminClient();
  const plantilla = await plantillaActual(db);
  if (!plantilla) return [];
  return (await clasesDePlantilla(db, plantilla)).map((c) => ({ v: `${c.tipo_id}|${c.dia_semana}|${c.hora}`, t: `${DIAS[c.dia_semana - 1]} ${c.hora.slice(0, 5)} · ${c.tipos_clase?.nombre ?? "Clase"}` }));
}

export async function huecosDe(persona: string): Promise<string[]> {
  const db = createAdminClient();
  const plantilla = await plantillaActual(db);
  if (!plantilla) return [];
  const { data } = await db.from("plantilla_fijas").select("tipo_id, dia_semana, hora").eq("plantilla_id", plantilla).eq("user_id", persona);
  return (data ?? []).map((c) => `${c.tipo_id}|${c.dia_semana}|${c.hora}`);
}

// Deja a la persona con exactamente esos días. Devuelve los que ya estaban llenos.
export async function ponerDiasFijos(persona: string, elegidos: string[]): Promise<string[]> {
  const db = createAdminClient();
  const plantilla = await plantillaActual(db);
  if (!plantilla || !elegidos.length) return [];
  const clases = await clasesDePlantilla(db, plantilla);
  await db.from("plantilla_fijas").delete().eq("plantilla_id", plantilla).eq("user_id", persona);
  const llenos: string[] = [];
  for (const c of clases.filter((c) => elegidos.includes(`${c.tipo_id}|${c.dia_semana}|${c.hora}`))) {
    const clave = { plantilla_id: plantilla, tipo_id: c.tipo_id, dia_semana: c.dia_semana, hora: c.hora };
    const { count } = await db.from("plantilla_fijas").select("id", { count: "exact", head: true }).match(clave);
    if ((count ?? 0) >= (c.plazas ?? c.tipos_clase?.plazas_max ?? 10)) llenos.push(`${DIAS[c.dia_semana - 1]} ${c.hora.slice(0, 5)}`);
    else await db.from("plantilla_fijas").insert({ user_id: persona, ...clave });
  }
  await sincronizarFijas(db, plantilla);
  return llenos;
}

// La hora de la plantilla a la que corresponde una clase del horario (la de la plantilla publicada ese día).
export async function huecoDeClase(db: Db, clase: { tipo_id: string; empieza_en: string }) {
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date(clase.empieza_en));
  const { data: pub } = await db.from("publicaciones_horario").select("plantilla_id").lte("desde", dia).gte("hasta", dia).order("creado_en", { ascending: false }).limit(1);
  const plantilla = pub?.[0]?.plantilla_id as string | undefined;
  if (!plantilla) return null;
  const hora = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" }).format(new Date(clase.empieza_en));
  const semana = new Date(dia + "T12:00:00Z").getUTCDay() || 7;
  const { data: h } = await db.from("plantilla_clases").select("plantilla_id, tipo_id, dia_semana, hora, plazas").match({ plantilla_id: plantilla, tipo_id: clase.tipo_id, dia_semana: semana, hora }).limit(1);
  return (h?.[0] ?? null) as { plantilla_id: string; tipo_id: string; dia_semana: number; hora: string; plazas: number | null } | null;
}

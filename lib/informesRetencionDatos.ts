import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { BonoR, DatosRet, EntrenoR, PerfilR, ReservaR, SesionR } from "@/lib/informesRetencion";

async function leerTodo<T>(tabla: string, seleccion: string, soloTerminados = false): Promise<T[]> {
  const admin = createAdminClient();
  const filas: T[] = [];
  for (let desde = 0; ; desde += 1000) {
    const base = admin.from(tabla).select(seleccion);
    const { data, error } = await (soloTerminados ? base.eq("estado", "terminado") : base).range(desde, desde + 999);
    if (error) throw new Error(error.message);
    const lote = (data ?? []) as unknown as T[];
    filas.push(...lote);
    if (lote.length < 1000) break;
  }
  return filas;
}

const uno = <T>(x: T | T[] | null | undefined): T | null => (Array.isArray(x) ? (x[0] ?? null) : (x ?? null));

// Lee lo necesario para el informe de Retención y Asistencia. Solo lee.
export async function leerDatosRetencion(): Promise<DatosRet> {
  const hace = new Date(Date.now() - 400 * 86400000).toISOString();
  const [perfiles, bonos, reservas, sesiones, entrenos] = await Promise.all([
    leerTodo<PerfilR>("profiles", "id, nombre, apellidos, email, rol, creado_en"),
    leerTodo<{ user_id: string; servicio: string; estado: string; activo_desde: string | null; caduca_en: string | null; creado_en: string; tipos_bono: { nombre: string } | { nombre: string }[] | null }>(
      "bonos",
      "user_id, servicio, estado, activo_desde, caduca_en, creado_en, tipos_bono(nombre)",
    ),
    leerTodo<{ user_id: string; estado: string; asistencia: string | null; es_prueba: boolean; sesiones_clase: { empieza_en: string; tipos_clase: { nombre: string } | { nombre: string }[] | null } | { empieza_en: string; tipos_clase: { nombre: string } | { nombre: string }[] | null }[] | null }>(
      "reservas",
      "user_id, estado, asistencia, es_prueba, sesiones_clase(empieza_en, tipos_clase(nombre))",
    ),
    leerTodo<{ plazas: number; empieza_en: string; estado: string; tipos_clase: { nombre: string } | { nombre: string }[] | null; reservas: { estado: string }[] }>("sesiones_clase", "plazas, empieza_en, estado, tipos_clase(nombre), reservas(estado)"),
    leerTodo<EntrenoR>("entrenos", "user_id, terminado_en", true).catch(() => [] as EntrenoR[]),
  ]);
  return {
    perfiles,
    bonos: bonos.map((b): BonoR => ({ user_id: b.user_id, servicio: b.servicio, estado: b.estado, activo_desde: b.activo_desde, caduca_en: b.caduca_en, creado_en: b.creado_en, nombre: uno(b.tipos_bono)?.nombre ?? "Bono" })),
    reservas: reservas.map((r): ReservaR => {
      const s = uno(r.sesiones_clase);
      return { user_id: r.user_id, estado: r.estado, asistencia: r.asistencia, es_prueba: r.es_prueba, empieza_en: s?.empieza_en ?? null, tipo: uno(s?.tipos_clase)?.nombre ?? "Clase" };
    }),
    sesiones: sesiones.map((s): SesionR => ({ plazas: s.plazas, empieza_en: s.empieza_en, estado: s.estado, tipo: uno(s.tipos_clase)?.nombre ?? "Clase", ocupadas: s.reservas.filter((r) => r.estado === "reservada").length })),
    entrenos: entrenos.filter((e) => e.terminado_en && e.terminado_en >= hace).map((e) => ({ user_id: e.user_id, terminado_en: e.terminado_en })),
  };
}

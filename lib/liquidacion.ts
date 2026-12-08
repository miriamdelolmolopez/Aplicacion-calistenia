import "server-only";
import { instanteMadrid, sumarDias } from "@/lib/fechas";
import { createAdminClient } from "@/lib/supabase/admin";
import { calcularSesiones, resumenPorCoach, type FilaReserva, type InfoBono, type InfoPago, type ResumenCoach, type SesionInforme } from "@/lib/liquidacionCalculo";

export type DatosEntrenadores = {
  desde: string;
  hasta: string;
  sesiones: SesionInforme[];
  resumen: ResumenCoach[];
  coaches: { id: string | null; nombre: string }[];
};

type Admin = ReturnType<typeof createAdminClient>;

// Lee todas las filas aunque pasen de 1000 (la base de datos entrega como máximo 1000 de una vez).
async function leerTodo<T>(pedir: (desde: number, hasta: number) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const todas: T[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await pedir(desde, desde + 999);
    if (error) throw new Error("No se han podido leer los datos.");
    const lote = (data ?? []) as T[];
    todas.push(...lote);
    if (lote.length < 1000) break;
  }
  return todas;
}

async function porLotes<T>(ids: string[], pedir: (lote: string[]) => PromiseLike<{ data: unknown }>): Promise<T[]> {
  const fuera: T[] = [];
  for (let i = 0; i < ids.length; i += 150) {
    const { data } = await pedir(ids.slice(i, i + 150));
    fuera.push(...((data ?? []) as T[]));
  }
  return fuera;
}

// Clases, asistentes y lo que vale cada clase (según el bono que se usó) entre dos días, ambos incluidos (formato AAAA-MM-DD, hora de Madrid).
export async function datosEntrenadores(desde: string, hasta: string): Promise<DatosEntrenadores> {
  const admin: Admin = createAdminClient();
  const inicio = instanteMadrid(desde, "00:00");
  const fin = instanteMadrid(sumarDias(hasta, 1), "00:00");
  if (!inicio || !fin) throw new Error("Periodo no válido.");

  const sesionesBd = await leerTodo<{ id: string; empieza_en: string; plazas: number; estado: string; coach_id: string | null; tipos_clase: { nombre: string } | null }>((d, h) =>
    admin
      .from("sesiones_clase")
      .select("id, empieza_en, plazas, estado, coach_id, tipos_clase(nombre)")
      .gte("empieza_en", inicio.toISOString())
      .lt("empieza_en", fin.toISOString())
      .order("empieza_en")
      .range(d, h),
  );

  const ids = sesionesBd.map((s) => s.id);
  const reservasBd = await porLotes<{ id: string; sesion_id: string; user_id: string; bono_id: string | null; asistencia: string | null; es_prueba: boolean | null; creditos: number | null }>(ids, (lote) =>
    admin.from("reservas").select("id, sesion_id, user_id, bono_id, asistencia, es_prueba, creditos").in("sesion_id", lote).eq("estado", "reservada"),
  );

  const bonoIds = [...new Set(reservasBd.map((r) => r.bono_id).filter((x): x is string => !!x))];
  const bonosBd = await porLotes<{ id: string; clases_total: number; pago_id: string | null; tipos_bono: { nombre: string; iva_porcentaje: number | null } | null }>(bonoIds, (lote) =>
    admin.from("bonos").select("id, clases_total, pago_id, tipos_bono(nombre, iva_porcentaje)").in("id", lote),
  );
  const bonos = new Map<string, InfoBono>(
    bonosBd.map((b) => [b.id, { id: b.id, clasesTotal: b.clases_total, pagoId: b.pago_id, nombre: b.tipos_bono?.nombre ?? "Tarifa", ivaPorcentaje: b.tipos_bono?.iva_porcentaje ?? 21 }]),
  );

  const pagosDeBonos = await porLotes<{ id: string; bono_id: string | null; importe_centimos: number; estado: string; unidades: number | null }>(bonoIds, (lote) =>
    admin.from("pagos").select("id, bono_id, importe_centimos, estado, unidades").in("bono_id", lote),
  );
  const idsPagoVinculado = [...new Set(bonosBd.map((b) => b.pago_id).filter((x): x is string => !!x && !pagosDeBonos.some((p) => p.id === x)))];
  const pagosVinculados = await porLotes<{ id: string; bono_id: string | null; importe_centimos: number; estado: string; unidades: number | null }>(idsPagoVinculado, (lote) =>
    admin.from("pagos").select("id, bono_id, importe_centimos, estado, unidades").in("id", lote),
  );
  const pagos: InfoPago[] = [...pagosDeBonos, ...pagosVinculados].map((p) => ({ id: p.id, bonoId: p.bono_id, importeCentimos: p.importe_centimos, unidades: p.unidades ?? 1, estado: p.estado }));

  // Nombres de las personas que vinieron y de los entrenadores.
  const personaIds = [...new Set([...reservasBd.map((r) => r.user_id), ...sesionesBd.map((s) => s.coach_id).filter((x): x is string => !!x)])];
  const perfiles = await porLotes<{ id: string; nombre: string | null; apellidos: string | null }>(personaIds, (lote) => admin.from("profiles").select("id, nombre, apellidos").in("id", lote));
  const nombres = new Map(perfiles.map((p) => [p.id, [p.nombre, p.apellidos].filter(Boolean).join(" ").trim() || "Persona"]));

  const sesiones = calcularSesiones({
    sesiones: sesionesBd.map((s) => ({ id: s.id, empiezaEn: s.empieza_en, tipo: s.tipos_clase?.nombre ?? "Clase", coachId: s.coach_id, plazas: s.plazas, cancelada: s.estado === "cancelada" })),
    reservas: reservasBd.map((r): FilaReserva => ({ reservaId: r.id, sesionId: r.sesion_id, userId: r.user_id, bonoId: r.bono_id, asistencia: r.asistencia, esPrueba: !!r.es_prueba, creditos: r.creditos ?? 1 })),
    bonos,
    pagos,
    nombres,
    ahora: new Date(),
  });

  // Quién de las personas de prueba ha pagado después alguna tarifa.
  const deLaPrueba = [...new Set(sesiones.flatMap((s) => s.asistentes.filter((a) => a.prueba).map((a) => a.userId)))];
  const pagadoras = await porLotes<{ user_id: string }>(deLaPrueba, (lote) => admin.from("pagos").select("user_id").in("user_id", lote).eq("estado", "pagado").gt("importe_centimos", 0));
  const pagaron = new Set(pagadoras.map((p) => p.user_id));

  const nombreCoach = (id: string | null) => (id ? nombres.get(id) ?? "Entrenador/a" : "Sin entrenador/a");
  const resumen = resumenPorCoach(sesiones, nombreCoach, pagaron);
  const coaches = [...new Set(sesiones.map((s) => s.coachId))].map((id) => ({ id, nombre: nombreCoach(id) }));
  return { desde, hasta, sesiones, resumen, coaches };
}

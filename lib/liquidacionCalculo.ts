// Cuentas de la liquidación de entrenadores. Sin acceso a la base de datos: así se puede probar con «npm test».
//
// Idea: cada clase que se gasta de un bono vale (precio del bono sin IVA) ÷ (clases del bono).
// Cada clase asistida suma ese valor al entrenador que la dio. Las clases de prueba y las de bonos gratuitos valen 0.

export type FilaReserva = {
  reservaId: string;
  sesionId: string;
  userId: string;
  bonoId: string | null;
  asistencia: string | null; // 'asistio', 'no_asistio' o vacío (sin marcar)
  esPrueba: boolean;
  creditos: number;
};

export type InfoBono = { id: string; clasesTotal: number; pagoId: string | null; nombre: string; ivaPorcentaje: number };
export type InfoPago = { id: string; bonoId: string | null; importeCentimos: number; unidades: number; estado: string };

export type Asistente = {
  reservaId: string;
  userId: string;
  nombre: string;
  bono: string; // nombre de la tarifa
  valorCentimos: number; // sin IVA
  prueba: boolean;
  asistencia: string | null;
  vino: boolean; // false = marcada como «no vino»
};

export type SesionInforme = {
  id: string;
  empiezaEn: string; // ISO
  tipo: string;
  coachId: string | null;
  plazas: number;
  cancelada: boolean;
  pasada: boolean;
  asistentes: Asistente[];
  ingresosCentimos: number; // solo de quienes vinieron
};

export type ResumenCoach = {
  coachId: string | null;
  nombre: string;
  clases: number; // clases ya dadas (no canceladas)
  previstas: number; // clases futuras
  asistencias: number;
  pruebas: number; // asistencias de clase de prueba
  convertidas: number; // personas de prueba que después han pagado alguna tarifa
  plazas: number;
  noVinieron: number;
  ingresosCentimos: number;
};

// Valor de UNA clase de ese bono, en céntimos y sin IVA (con decimales).
export function valorClaseBono(bono: InfoBono, pagosDelBono: InfoPago[], pagoPorId: Map<string, InfoPago>): number {
  if (!(bono.clasesTotal > 0)) return 0;
  let total = 0;
  const vinculado = bono.pagoId ? pagoPorId.get(bono.pagoId) : undefined;
  if (vinculado) {
    // Varias unidades de una tarifa en un solo pago: cada bono vale su parte.
    if (vinculado.estado !== "anulado") total = vinculado.importeCentimos / Math.max(1, vinculado.unidades);
  } else {
    total = pagosDelBono.filter((p) => p.estado !== "anulado").reduce((s, p) => s + p.importeCentimos, 0);
  }
  const base = total / (1 + (bono.ivaPorcentaje || 0) / 100);
  return base / bono.clasesTotal;
}

export function calcularSesiones(args: {
  sesiones: { id: string; empiezaEn: string; tipo: string; coachId: string | null; plazas: number; cancelada: boolean }[];
  reservas: FilaReserva[];
  bonos: Map<string, InfoBono>;
  pagos: InfoPago[];
  nombres: Map<string, string>;
  ahora: Date;
}): SesionInforme[] {
  const pagoPorId = new Map(args.pagos.map((p) => [p.id, p]));
  const pagosDeBono = new Map<string, InfoPago[]>();
  for (const p of args.pagos) {
    if (!p.bonoId) continue;
    const lista = pagosDeBono.get(p.bonoId) ?? [];
    lista.push(p);
    pagosDeBono.set(p.bonoId, lista);
  }
  const valores = new Map<string, number>();
  const valorDe = (bonoId: string | null): number => {
    if (!bonoId) return 0;
    const guardado = valores.get(bonoId);
    if (guardado !== undefined) return guardado;
    const b = args.bonos.get(bonoId);
    const v = b ? valorClaseBono(b, pagosDeBono.get(bonoId) ?? [], pagoPorId) : 0;
    valores.set(bonoId, v);
    return v;
  };

  const porSesion = new Map<string, FilaReserva[]>();
  for (const r of args.reservas) {
    const l = porSesion.get(r.sesionId) ?? [];
    l.push(r);
    porSesion.set(r.sesionId, l);
  }

  return args.sesiones.map((s) => {
    const pasada = new Date(s.empiezaEn).getTime() <= args.ahora.getTime();
    const asistentes: Asistente[] = (porSesion.get(s.id) ?? []).map((r) => {
      const vino = r.asistencia !== "no_asistio";
      const valor = r.esPrueba ? 0 : valorDe(r.bonoId) * Math.max(1, r.creditos);
      return {
        reservaId: r.reservaId,
        userId: r.userId,
        nombre: args.nombres.get(r.userId) ?? "Persona",
        bono: r.esPrueba ? "Clase de prueba" : (r.bonoId ? args.bonos.get(r.bonoId)?.nombre : undefined) ?? "Sin tarifa",
        valorCentimos: valor,
        prueba: r.esPrueba,
        asistencia: r.asistencia,
        vino,
      };
    });
    const ingresos = asistentes.filter((a) => a.vino).reduce((suma, a) => suma + a.valorCentimos, 0);
    return { id: s.id, empiezaEn: s.empiezaEn, tipo: s.tipo, coachId: s.coachId, plazas: s.plazas, cancelada: s.cancelada, pasada, asistentes, ingresosCentimos: ingresos };
  });
}

export function resumenPorCoach(sesiones: SesionInforme[], nombreCoach: (id: string | null) => string, pagaron: Set<string>): ResumenCoach[] {
  const mapa = new Map<string, ResumenCoach & { personasPrueba: Set<string> }>();
  for (const s of sesiones) {
    if (s.cancelada) continue;
    const clave = s.coachId ?? "sin";
    let c = mapa.get(clave);
    if (!c) {
      c = { coachId: s.coachId, nombre: nombreCoach(s.coachId), clases: 0, previstas: 0, asistencias: 0, pruebas: 0, convertidas: 0, plazas: 0, noVinieron: 0, ingresosCentimos: 0, personasPrueba: new Set() };
      mapa.set(clave, c);
    }
    if (!s.pasada) {
      c.previstas += 1;
      continue;
    }
    c.clases += 1;
    c.plazas += s.plazas;
    for (const a of s.asistentes) {
      if (!a.vino) {
        c.noVinieron += 1;
        continue;
      }
      c.asistencias += 1;
      if (a.prueba) {
        c.pruebas += 1;
        c.personasPrueba.add(a.userId);
      }
    }
    c.ingresosCentimos += s.ingresosCentimos;
  }
  return [...mapa.values()]
    .map(({ personasPrueba, ...c }) => ({ ...c, convertidas: [...personasPrueba].filter((u) => pagaron.has(u)).length }))
    .sort((a, b) => b.ingresosCentimos - a.ingresosCentimos);
}

// Lo que se paga a un entrenador: porcentaje de lo que han generado sus clases (menos el material que se le imputa) más lo fijo por clase de prueba.
export function pagoEntrenador(p: { ingresosCentimos: number; porcentaje: number; materialCentimos: number; pruebas: number; porPruebaCentimos: number }): { netoCentimos: number; porcentajeCentimos: number; pruebasCentimos: number; totalCentimos: number } {
  const neto = Math.max(0, p.ingresosCentimos - Math.max(0, p.materialCentimos));
  const porcentaje = Math.round((neto * Math.min(100, Math.max(0, p.porcentaje))) / 100);
  const pruebas = Math.max(0, p.pruebas) * Math.max(0, p.porPruebaCentimos);
  return { netoCentimos: neto, porcentajeCentimos: porcentaje, pruebasCentimos: pruebas, totalCentimos: porcentaje + pruebas };
}

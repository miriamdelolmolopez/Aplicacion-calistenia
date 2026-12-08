// Informe de Retención y Asistencia. El cálculo es una función pura (calcularRetencion) para poder probarlo;
// la lectura de la base de datos está aparte (lib/informesRetencionDatos.ts).
import { claveDia } from "./fechas.ts";
import { eventosPerdida } from "./perdidas.ts";
import type { Servicio } from "./serviciosFiltro.ts";

export type PerfilR = { id: string; nombre: string | null; apellidos: string | null; email: string | null; rol: string; creado_en: string };
export type BonoR = { user_id: string; servicio: string; estado: string; activo_desde: string | null; caduca_en: string | null; creado_en: string; nombre: string };
export type ReservaR = { user_id: string; estado: string; asistencia: string | null; es_prueba: boolean; empieza_en: string | null; tipo: string };
export type SesionR = { plazas: number; empieza_en: string; estado: string; tipo: string; ocupadas: number };
export type EntrenoR = { user_id: string; terminado_en: string };
export type DatosRet = { perfiles: PerfilR[]; bonos: BonoR[]; reservas: ReservaR[]; sesiones: SesionR[]; entrenos: EntrenoR[] };

export type LineaR = { id: string; nombre: string; detalle: string; pill: string; urgente?: boolean };
export type Retencion = {
  conClases: boolean; // hay algún servicio con clases (grupal / individual) elegido
  conOnline: boolean;
  retencion: { base: number; siguen: number } | null;
  asistencia: { pct: number | null; asistieron: number; noVinieron: number; sinMarcar: number };
  renovaciones: { terminados: number; renovados: number; pct: number | null };
  reservas: { asistieron: number; aTiempo: number; tarde: number; noVinieron: number; total: number };
  mapa: { horas: string[]; dias: { dia: string; celdas: (number | null)[] }[] };
  porClase: { texto: string; valor: number }[];
  cohortes: { mes: string; personas: number; celdas: Record<number, number | null> }[];
  permanencia: { texto: string; valor: number }[];
  permanenciaMedia: number | null; // meses
  meses: string[];
  serieAsistencia: number[];
  riesgo: LineaR[];
  riesgoN: number;
  seAcaban: LineaR[];
  ausencias: { lineas: LineaR[]; total: number };
  constantes: LineaR[];
  online: { diasQueEntrenan: { texto: string; valor: number }[]; entrenos: number; personasEntrenando: number; sinEntrenar: LineaR[] };
};

const DIA = 86_400_000;
const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const ZONA = "Europe/Madrid";
const nombreDe = (p?: Pick<PerfilR, "nombre" | "apellidos" | "email">) => (p ? [p.nombre, p.apellidos].filter(Boolean).join(" ") || p.email || "(sin nombre)" : "(persona borrada)");
const diaSemana = (iso: string) => {
  const n = new Intl.DateTimeFormat("en-GB", { timeZone: ZONA, weekday: "long" }).format(new Date(iso));
  return ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].indexOf(n);
};
const horaDe = (iso: string) => new Intl.DateTimeFormat("es-ES", { timeZone: ZONA, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
const t = (iso: string | null) => (iso ? new Date(iso).getTime() : NaN);
const fin = (b: BonoR) => t(b.caduca_en);
const inicio = (b: BonoR) => t(b.activo_desde ?? b.creado_en);
const vigente = (b: BonoR, ahora: number) => b.estado === "activo" || (b.estado === "agotado" && fin(b) > ahora);
const sumaMeses = (iso: string, k: number) => {
  const d = new Date(iso);
  d.setUTCMonth(d.getUTCMonth() + k);
  return d.getTime();
};

export function ultimosMeses(hoy: string, cuantos: number): string[] {
  let a = Number(hoy.slice(0, 4));
  let m = Number(hoy.slice(5, 7));
  const l: string[] = [];
  for (let i = 0; i < cuantos; i++) {
    l.unshift(`${a}-${String(m).padStart(2, "0")}`);
    m -= 1;
    if (m === 0) {
      m = 12;
      a -= 1;
    }
  }
  return l;
}

export function calcularRetencion(datos: DatosRet, rango: { desde: string; hasta: string }, hoy: string, servicios: Servicio[] | null, ahora: number = Date.now()): Retencion {
  const conClases = servicios === null || servicios.includes("grupal") || servicios.includes("individual");
  const conOnline = servicios === null || servicios.includes("online");
  const personas = new Map(datos.perfiles.map((p) => [p.id, p]));
  const bonos = datos.bonos.filter((b) => b.estado !== "anulado" && (servicios === null || (servicios as string[]).includes(b.servicio)));
  const porPersona = new Map<string, BonoR[]>();
  for (const b of bonos) porPersona.set(b.user_id, [...(porPersona.get(b.user_id) ?? []), b]);
  const enRango = (iso: string | null) => !!iso && claveDia(iso) >= rango.desde && claveDia(iso) <= rango.hasta;
  const pasada = (iso: string | null) => !!iso && new Date(iso).getTime() <= ahora;

  // Reservas de clases ya dadas en el periodo.
  const reservasP = conClases ? datos.reservas.filter((r) => enRango(r.empieza_en) && pasada(r.empieza_en)) : [];
  const asistieron = reservasP.filter((r) => r.estado === "reservada" && r.asistencia === "asistio").length;
  const noVinieron = reservasP.filter((r) => r.estado === "reservada" && r.asistencia === "no_asistio").length;
  const sinMarcar = reservasP.filter((r) => r.estado === "reservada" && r.asistencia === null).length;
  const aTiempo = reservasP.filter((r) => r.estado === "cancelada").length;
  const tarde = reservasP.filter((r) => r.estado === "cancelada_tarde").length;
  const marcadas = asistieron + noVinieron;

  // Retención: de quienes tenían un bono en vigor al empezar el periodo, cuántas no han pasado a «perdidas» dentro del periodo.
  const desdeMs = new Date(`${rango.desde}T00:00:00Z`).getTime();
  const hastaMs = Math.min(new Date(`${rango.hasta}T23:59:59Z`).getTime(), ahora);
  const eventos = new Map<string, ReturnType<typeof eventosPerdida>>();
  for (const [id, l] of porPersona) eventos.set(id, eventosPerdida(l.map((b) => ({ estado: b.estado, activo_desde: b.activo_desde, caduca_en: b.caduca_en, creado_en: b.creado_en })), ahora));
  const activaEn = (id: string, ms: number) => (porPersona.get(id) ?? []).some((b) => inicio(b) <= ms && fin(b) >= ms);
  const base = [...porPersona.keys()].filter((id) => activaEn(id, desdeMs));
  const siguen = base.filter((id) => !(eventos.get(id) ?? []).some((e) => e.limite >= desdeMs && e.limite <= hastaMs));
  const retencion = base.length === 0 ? null : { base: base.length, siguen: siguen.length };

  // Renovaciones: de los bonos que terminaron en el periodo, los que tuvieron relevo antes de 7 días.
  let terminados = 0;
  let renovados = 0;
  for (const [, l] of porPersona) {
    for (const b of l) {
      const f = fin(b);
      if (b.estado === "activo" || b.estado === "en_cola" || Number.isNaN(f) || f > ahora || f < desdeMs || f > hastaMs) continue;
      terminados += 1;
      if (l.some((c) => c !== b && (c.estado === "activo" || c.estado === "en_cola" || fin(c) > f) && inicio(c) <= f + 7 * DIA)) renovados += 1;
    }
  }

  // Cuándo se llenan las clases: ocupación media por día de la semana y hora.
  const sesionesP = conClases ? datos.sesiones.filter((s) => s.estado === "programada" && enRango(s.empieza_en) && pasada(s.empieza_en) && s.plazas > 0) : [];
  const porHora = new Map<string, number>();
  for (const s of sesionesP) porHora.set(horaDe(s.empieza_en), (porHora.get(horaDe(s.empieza_en)) ?? 0) + 1);
  const horas = [...porHora.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([h]) => h).sort();
  const cel = new Map<string, { suma: number; n: number }>();
  for (const s of sesionesP) {
    const h = horaDe(s.empieza_en);
    if (!horas.includes(h)) continue;
    const k = `${diaSemana(s.empieza_en)}|${h}`;
    const c = cel.get(k) ?? { suma: 0, n: 0 };
    cel.set(k, { suma: c.suma + Math.min(1, s.ocupadas / s.plazas), n: c.n + 1 });
  }
  const mapa = {
    horas,
    dias: DIAS.map((dia, d) => ({ dia, celdas: horas.map((h) => (cel.has(`${d}|${h}`) ? Math.round((cel.get(`${d}|${h}`)!.suma / cel.get(`${d}|${h}`)!.n) * 100) : null)) })).filter((f) => f.celdas.some((c) => c !== null)),
  };

  // Asistencia por clase (tipo, día y hora).
  const claseG = new Map<string, { a: number; n: number }>();
  for (const r of reservasP) {
    if (r.estado !== "reservada" || r.asistencia === null || !r.empieza_en) continue;
    const k = `${r.tipo} · ${DIAS[diaSemana(r.empieza_en)].toLowerCase()} ${horaDe(r.empieza_en)}`;
    const g = claseG.get(k) ?? { a: 0, n: 0 };
    claseG.set(k, { a: g.a + (r.asistencia === "asistio" ? 1 : 0), n: g.n + 1 });
  }
  const porClase = [...claseG.entries()].map(([texto, g]) => ({ texto, valor: Math.round((g.a / g.n) * 100), n: g.n })).sort((a, b) => b.valor - a.valor || b.n - a.n).slice(0, 8).map(({ texto, valor }) => ({ texto, valor }));

  // Cuánto tiempo se quedan: cada fila es el grupo que empezó ese mes.
  const primero = new Map<string, BonoR>();
  for (const b of [...bonos].sort((x, y) => inicio(x) - inicio(y))) if (!primero.has(b.user_id)) primero.set(b.user_id, b);
  const mesesCoh = ultimosMeses(hoy, 9).slice(0, 8);
  const cohortes = mesesCoh.map((mes) => {
    const grupo = [...primero.values()].filter((b) => claveDia(b.activo_desde ?? b.creado_en).slice(0, 7) === mes);
    const celdas: Record<number, number | null> = {};
    for (const k of [1, 2, 3, 6]) {
      const hitos = grupo.map((b) => ({ id: b.user_id, ms: sumaMeses(`${mes}-01T00:00:00Z`, k) }));
      celdas[k] = grupo.length === 0 || hitos[0].ms > ahora ? null : Math.round((hitos.filter((h) => activaEn(h.id, h.ms)).length / grupo.length) * 100);
    }
    return { mes, personas: grupo.length, celdas };
  });

  // Cuánto llevan contigo (personas con bono en vigor ahora).
  const activos = [...porPersona.entries()].filter(([, l]) => l.some((b) => vigente(b, ahora)));
  const meses_ = activos.map(([id]) => (ahora - inicio(primero.get(id)!)) / (30.44 * DIA));
  const cubo = (a: number, b: number) => meses_.filter((m) => m >= a && m < b).length;
  const permanencia = [
    { texto: "Menos de 3 meses", valor: cubo(0, 3) },
    { texto: "3 a 6 meses", valor: cubo(3, 6) },
    { texto: "6 a 12 meses", valor: cubo(6, 12) },
    { texto: "Más de 12 meses", valor: cubo(12, Infinity) },
  ];
  const permanenciaMedia = meses_.length ? Math.round((meses_.reduce((a, b) => a + b, 0) / meses_.length) * 10) / 10 : null;

  // Asistencia mes a mes.
  const meses = ultimosMeses(hoy, 12);
  const serieAsistencia = meses.map((m) => {
    const rs = (conClases ? datos.reservas : []).filter((r) => r.estado === "reservada" && r.asistencia !== null && r.empieza_en && claveDia(r.empieza_en).slice(0, 7) === m);
    return rs.length ? Math.round((rs.filter((r) => r.asistencia === "asistio").length / rs.length) * 100) : 0;
  });

  // Última vez que vino o entrenó cada persona.
  const ultima = new Map<string, number>();
  const marca = (id: string, ms: number) => {
    if (ms <= ahora && ms > (ultima.get(id) ?? 0)) ultima.set(id, ms);
  };
  for (const r of datos.reservas) if (r.estado === "reservada" && r.asistencia === "asistio" && r.empieza_en) marca(r.user_id, t(r.empieza_en));
  for (const e of datos.entrenos) marca(e.user_id, t(e.terminado_en));
  const cuando = (id: string) => ultima.get(id) ?? inicio(primero.get(id)!);
  const diasSin = (id: string) => Math.floor((ahora - cuando(id)) / DIA);

  const tieneRelevo = (id: string, b: BonoR) => (porPersona.get(id) ?? []).some((c) => c !== b && (c.estado === "en_cola" || (vigente(c, ahora) && fin(c) > fin(b))));
  const soloOnline = (l: BonoR[]) => l.filter((b) => vigente(b, ahora)).every((b) => b.servicio === "online");
  const riesgoTodos: (LineaR & { orden: number })[] = [];
  for (const [id, l] of activos) {
    const d = diasSin(id);
    const limite = soloOnline(l) ? 7 : 14;
    const proximo = l.filter((b) => vigente(b, ahora) && fin(b) - ahora < 7 * DIA && fin(b) >= ahora && !tieneRelevo(id, b))[0];
    const nombre = nombreDe(personas.get(id));
    if (d > limite) riesgoTodos.push({ id, nombre, detalle: soloOnline(l) ? "Sin entrenar" : "Sin venir", pill: `${d} días`, urgente: d >= limite * 2, orden: d });
    else if (proximo) riesgoTodos.push({ id, nombre, detalle: `${proximo.nombre} acaba pronto y no tiene otro`, pill: `en ${Math.max(0, Math.ceil((fin(proximo) - ahora) / DIA))} días`, urgente: fin(proximo) - ahora < 2 * DIA, orden: 0 });
  }
  const riesgo = riesgoTodos.sort((a, b) => b.orden - a.orden).slice(0, 10).map((x) => ({ id: x.id, nombre: x.nombre, detalle: x.detalle, pill: x.pill, urgente: x.urgente }));

  const seAcaban: LineaR[] = [];
  for (const [id, l] of activos) {
    const b = l.filter((x) => vigente(x, ahora) && fin(x) >= ahora && fin(x) - ahora <= 14 * DIA && !tieneRelevo(id, x)).sort((x, y) => fin(x) - fin(y))[0];
    if (!b) continue;
    const n = Math.max(0, Math.ceil((fin(b) - ahora) / DIA));
    seAcaban.push({ id, nombre: nombreDe(personas.get(id)), detalle: b.nombre, pill: n <= 1 ? "mañana" : `en ${n} días`, urgente: n <= 2 });
  }
  seAcaban.sort((a, b) => Number(a.pill.replace(/\D/g, "") || 0) - Number(b.pill.replace(/\D/g, "") || 0));

  // Ausencias sin avisar y los más constantes.
  const veces = new Map<string, number>();
  const asistidas = new Map<string, { a: number; n: number }>();
  for (const r of reservasP) {
    if (r.estado !== "reservada" || r.asistencia === null) continue;
    if (r.asistencia === "no_asistio") veces.set(r.user_id, (veces.get(r.user_id) ?? 0) + 1);
    const g = asistidas.get(r.user_id) ?? { a: 0, n: 0 };
    asistidas.set(r.user_id, { a: g.a + (r.asistencia === "asistio" ? 1 : 0), n: g.n + 1 });
  }
  const ausLista = [...veces.entries()].sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ id, nombre: nombreDe(personas.get(id)), detalle: "No se presentó a su clase", pill: `${n} ${n === 1 ? "vez" : "veces"}`, urgente: n >= 3 }));
  const constantes = [...asistidas.entries()]
    .filter(([, g]) => g.a >= 2)
    .sort((a, b) => b[1].a / b[1].n - a[1].a / a[1].n || b[1].a - a[1].a)
    .slice(0, 5)
    .map(([id, g]) => ({ id, nombre: nombreDe(personas.get(id)), detalle: `Ha venido a ${g.a} de ${g.n} clases`, pill: `${Math.round((g.a / g.n) * 100)} %` }));

  // Entrenamiento online (a partir de los entrenos terminados).
  const entrenosP = conOnline ? datos.entrenos.filter((e) => enRango(e.terminado_en)) : [];
  const porDiaSem = DIAS.map((texto, d) => ({ texto, valor: entrenosP.filter((e) => diaSemana(e.terminado_en) === d).length }));
  const sinEntrenar: LineaR[] = conOnline
    ? activos
        .filter(([, l]) => l.some((b) => b.servicio === "online" && vigente(b, ahora)))
        .map(([id]) => ({ id, d: diasSin(id) }))
        .filter((x) => x.d > 7)
        .sort((a, b) => b.d - a.d)
        .slice(0, 8)
        .map((x) => ({ id: x.id, nombre: nombreDe(personas.get(x.id)), detalle: "Plan online en vigor", pill: `${x.d} días`, urgente: x.d >= 14 }))
    : [];

  return {
    conClases,
    conOnline,
    retencion,
    asistencia: { pct: marcadas ? Math.round((asistieron / marcadas) * 100) : null, asistieron, noVinieron, sinMarcar },
    renovaciones: { terminados, renovados, pct: terminados ? Math.round((renovados / terminados) * 100) : null },
    reservas: { asistieron, aTiempo, tarde, noVinieron, total: asistieron + aTiempo + tarde + noVinieron },
    mapa,
    porClase,
    cohortes,
    permanencia,
    permanenciaMedia,
    meses,
    serieAsistencia,
    riesgo,
    riesgoN: riesgoTodos.length,
    seAcaban,
    ausencias: { lineas: ausLista, total: [...veces.values()].reduce((a, b) => a + b, 0) },
    constantes,
    online: { diasQueEntrenan: porDiaSem, entrenos: entrenosP.length, personasEntrenando: new Set(entrenosP.map((e) => e.user_id)).size, sinEntrenar },
  };
}

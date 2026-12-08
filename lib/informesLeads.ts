// Informe de Conversión (de lead a cliente). El cálculo es una función pura (calcularConversion) para poder probarlo;
// la lectura de la base de datos está aparte (leerDatosLeads, en lib/informesLeadsDatos.ts).
import { claveDia } from "./fechas.ts";
import type { Servicio } from "./serviciosFiltro.ts";

export type EstadoL = { id: string; nombre: string; orden: number; es_ganado: boolean };
export type LeadL = {
  id: string;
  nombre: string;
  apellidos: string;
  estado_id: string;
  tipo: string | null; // online, presencial o hibrido
  tipo_id: string | null;
  destino: string;
  manual: boolean;
  etiqueta_ids: string[];
  cliente_id: string | null;
  llegada_en: string;
  actualizado_en: string;
};
export type DatosLeads = {
  estados: EstadoL[];
  leads: LeadL[];
  tipos: { id: string; nombre: string }[];
  etiquetas: { id: string; nombre: string }[];
  clientesCreados: Record<string, string>; // cliente_id -> fecha en que se creó su cuenta
};

export type LineaLead = { id: string; nombre: string; detalle: string; pill: string; urgente?: boolean };
export type Grupo = { texto: string; leads: number; ganados: number };

export type Conversion = {
  hayEstados: boolean;
  leads: number;
  porFormulario: number;
  aMano: number;
  ganados: number;
  tasa: number; // 0-100
  tiempoMedio: number | null; // días
  pasos: { nombre: string; n: number }[];
  origen: Grupo[];
  porTipo: Grupo[];
  porEtiqueta: Grupo[];
  meses: string[]; // AAAA-MM, 12 últimos
  serieLeads: number[];
  serieGanados: number[];
  serieTasa: number[];
  serieTiempo: number[];
  parados: LineaLead[];
  ofertas: LineaLead[];
  perdidos: LineaLead[];
};

const DIA = 86400000;
const esPerdido = (e: EstadoL) => !e.es_ganado && /perdid|descart/i.test(e.nombre);
const esEspera = (e: EstadoL) => !e.es_ganado && /espera/i.test(e.nombre);
const nombreDe = (l: Pick<LeadL, "nombre" | "apellidos">) => [l.nombre, l.apellidos].filter(Boolean).join(" ") || "(sin nombre)";
const diasEntre = (a: string, b: string) => Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / DIA));

// Un lead cuenta con un filtro de servicios si su tipo (online / presencial / híbrido) encaja con alguno de los elegidos.
export function leadEncaja(tipo: string | null, servicios: Servicio[] | null): boolean {
  if (servicios === null) return true;
  if (tipo === null || tipo === "") return false;
  const online = servicios.includes("online");
  const presencial = servicios.includes("grupal") || servicios.includes("individual");
  if (tipo === "online") return online;
  if (tipo === "presencial") return presencial;
  return online || presencial; // híbrido
}

export function ultimosMesesDe(hoy: string, cuantos: number): string[] {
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

export function calcularConversion(datos: DatosLeads, rango: { desde: string; hasta: string }, hoy: string, servicios: Servicio[] | null, ahoraMs: number = Date.now()): Conversion {
  const { estados } = datos;
  const porId = new Map(estados.map((e) => [e.id, e]));
  const ordenados = [...estados].sort((x, y) => x.orden - y.orden);
  const vacio: Conversion = {
    hayEstados: estados.length > 0,
    leads: 0,
    porFormulario: 0,
    aMano: 0,
    ganados: 0,
    tasa: 0,
    tiempoMedio: null,
    pasos: [],
    origen: [],
    porTipo: [],
    porEtiqueta: [],
    meses: ultimosMesesDe(hoy, 12),
    serieLeads: Array(12).fill(0),
    serieGanados: Array(12).fill(0),
    serieTasa: Array(12).fill(0),
    serieTiempo: Array(12).fill(0),
    parados: [],
    ofertas: [],
    perdidos: [],
  };
  if (estados.length === 0) return vacio;

  const todos = datos.leads.filter((l) => leadEncaja(l.tipo, servicios));
  const ganado = (l: LeadL) => !!porId.get(l.estado_id)?.es_ganado;
  const dia = (l: LeadL) => claveDia(l.llegada_en);
  const enRango = (d: string) => d >= rango.desde && d <= rango.hasta;
  const cohorte = todos.filter((l) => enRango(dia(l)));
  const ganados = cohorte.filter(ganado);

  // Tiempo hasta ser cliente: desde que llega el lead hasta que se crea la cuenta del cliente.
  const tiempos = (lista: LeadL[]) =>
    lista
      .filter((l) => l.cliente_id && datos.clientesCreados[l.cliente_id])
      .map((l) => diasEntre(l.llegada_en, datos.clientesCreados[l.cliente_id as string]));
  const media = (n: number[]) => (n.length ? n.reduce((a, b) => a + b, 0) / n.length : null);

  // El camino: estados en orden, sin los de «espera» ni «perdido». Cada lead cuenta en su estado actual y en los anteriores;
  // los perdidos y en espera solo cuentan en el primer paso (no se sabe hasta dónde llegaron).
  const pasosEstados = ordenados.filter((e) => !esPerdido(e) && !esEspera(e));
  const ordenDe = (l: LeadL) => porId.get(l.estado_id)?.orden ?? -1;
  const pasos = pasosEstados.map((e, k) => ({
    nombre: e.nombre,
    n: k === 0 ? cohorte.length : cohorte.filter((l) => !esPerdido(porId.get(l.estado_id)!) && !esEspera(porId.get(l.estado_id)!) && ordenDe(l) >= e.orden).length,
  }));

  const agrupar = (clave: (l: LeadL) => string | null): Grupo[] => {
    const m = new Map<string, Grupo>();
    for (const l of cohorte) {
      const k = clave(l);
      if (!k) continue;
      const g = m.get(k) ?? { texto: k, leads: 0, ganados: 0 };
      g.leads += 1;
      if (ganado(l)) g.ganados += 1;
      m.set(k, g);
    }
    return [...m.values()].sort((a, b) => b.leads - a.leads || a.texto.localeCompare(b.texto, "es"));
  };
  const nombreTipo = new Map(datos.tipos.map((t) => [t.id, t.nombre]));
  const TIPO_TXT: Record<string, string> = { online: "Online", presencial: "Presencial", hibrido: "Híbrido" };
  const nombreEtiqueta = new Map(datos.etiquetas.map((t) => [t.id, t.nombre]));

  // Etiquetas: un lead con varias cuenta en cada una.
  const porEtiqueta: Grupo[] = (() => {
    const m = new Map<string, Grupo>();
    for (const l of cohorte)
      for (const id of l.etiqueta_ids) {
        const nombre = nombreEtiqueta.get(id);
        if (!nombre) continue;
        const g = m.get(nombre) ?? { texto: nombre, leads: 0, ganados: 0 };
        g.leads += 1;
        if (ganado(l)) g.ganados += 1;
        m.set(nombre, g);
      }
    return [...m.values()].sort((a, b) => b.leads - a.leads || a.texto.localeCompare(b.texto, "es"));
  })();

  // Mes a mes (los 12 últimos): los leads que llegaron ese mes y cuántos son ya clientes.
  const meses = vacio.meses;
  const serieLeads = meses.map((m) => todos.filter((l) => dia(l).slice(0, 7) === m).length);
  const serieGanados = meses.map((m) => todos.filter((l) => dia(l).slice(0, 7) === m && ganado(l)).length);
  const serieTasa = serieLeads.map((n, k) => (n > 0 ? Math.round((serieGanados[k] / n) * 100) : 0));
  const serieTiempo = meses.map((m) => Math.round((media(tiempos(todos.filter((l) => dia(l).slice(0, 7) === m && ganado(l)))) ?? 0) * 10) / 10);

  // Listas para actuar.
  const sinCambios = (l: LeadL) => diasEntre(l.actualizado_en, new Date(ahoraMs).toISOString());
  const abiertos = todos.filter((l) => {
    const e = porId.get(l.estado_id);
    return !!e && !e.es_ganado && !esPerdido(e) && !esEspera(e);
  });
  const parados = abiertos
    .filter((l) => sinCambios(l) > 7)
    .sort((a, b) => sinCambios(b) - sinCambios(a))
    .slice(0, 8)
    .map((l) => ({ id: l.id, nombre: nombreDe(l), detalle: porId.get(l.estado_id)?.nombre ?? "", pill: `${sinCambios(l)} días`, urgente: sinCambios(l) >= 14 }));
  const ofertas = abiertos
    .filter((l) => /oferta/i.test(porId.get(l.estado_id)?.nombre ?? ""))
    .sort((a, b) => sinCambios(b) - sinCambios(a))
    .slice(0, 8)
    .map((l) => ({ id: l.id, nombre: nombreDe(l), detalle: "Oferta enviada, sin respuesta", pill: `${sinCambios(l)} ${sinCambios(l) === 1 ? "día" : "días"}`, urgente: sinCambios(l) >= 7 }));
  const perdidos = todos
    .filter((l) => {
      const e = porId.get(l.estado_id);
      return !!e && esPerdido(e) && enRango(claveDia(l.actualizado_en));
    })
    .sort((a, b) => b.actualizado_en.localeCompare(a.actualizado_en))
    .slice(0, 12)
    .map((l) => ({ id: l.id, nombre: nombreDe(l), detalle: `Llegó el ${claveDia(l.llegada_en).split("-").reverse().join("/")}`, pill: claveDia(l.actualizado_en).split("-").reverse().join("/") }));

  return {
    hayEstados: true,
    leads: cohorte.length,
    porFormulario: cohorte.filter((l) => !l.manual).length,
    aMano: cohorte.filter((l) => l.manual).length,
    ganados: ganados.length,
    tasa: cohorte.length ? Math.round((ganados.length / cohorte.length) * 100) : 0,
    tiempoMedio: media(tiempos(ganados)),
    pasos,
    origen: agrupar((l) => l.destino || "Sin origen"),
    porTipo: agrupar((l) => (l.tipo_id && nombreTipo.get(l.tipo_id)) || (l.tipo ? (TIPO_TXT[l.tipo] ?? l.tipo) : null)),
    porEtiqueta,
    meses,
    serieLeads,
    serieGanados,
    serieTasa,
    serieTiempo,
    parados,
    ofertas,
    perdidos,
  };
}

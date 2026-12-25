// Cada cuánto se cobra una suscripción. Lo usan la tarifa, la oferta y la ficha.
export type Periodo = "semanas" | "meses";

export const PERIODOS = [
  { v: "mes-1", t: "Cada mes", cada: 1, periodo: "meses" as Periodo, facturacion: "mensual" },
  { v: "mes-3", t: "Cada 3 meses (trimestral)", cada: 3, periodo: "meses" as Periodo, facturacion: "trimestral" },
  { v: "mes-6", t: "Cada 6 meses (semestral)", cada: 6, periodo: "meses" as Periodo, facturacion: "semestral" },
  { v: "mes-12", t: "Cada año", cada: 12, periodo: "meses" as Periodo, facturacion: "anual" },
];

// La opción del desplegable que corresponde a lo guardado en una tarifa.
export const cobroDe = (facturacion?: string | null) =>
  facturacion === "varios" ? "varios" : facturacion === "manual" || facturacion === "semanal" ? "otro" : (PERIODOS.find((p) => p.facturacion === facturacion)?.v ?? "unico");

// «al mes», «cada 2 semanas»…
export function cadaTexto(cada: number, periodo: string, en = false) {
  if (periodo === "semanas") return cada === 1 ? (en ? "a week" : "a la semana") : en ? `every ${cada} weeks` : `cada ${cada} semanas`;
  if (cada === 1) return en ? "a month" : "al mes";
  if (cada === 12) return en ? "a year" : "al año";
  return en ? `every ${cada} months` : `cada ${cada} meses`;
}

export function sumarPeriodo(fecha: Date, cada: number, periodo: string) {
  const f = new Date(fecha);
  if (periodo === "semanas") f.setUTCDate(f.getUTCDate() + 7 * cada);
  else f.setUTCMonth(f.getUTCMonth() + cada);
  return f;
}

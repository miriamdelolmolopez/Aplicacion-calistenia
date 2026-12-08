// Cuándo se da por perdida a una persona: se le acaba o caduca el bono y pasan más de 7 días sin que vuelva a contratar nada.
// Este archivo no toca la base de datos: solo calcula, para poder probarlo (npm test).

export const DIAS_PARA_PERDIDA = 7;
const DIA = 86_400_000;

export type BonoPerdida = { estado: string; activo_desde: string | null; caduca_en: string | null; creado_en: string };
export type EventoPerdida = { fin: number; limite: number }; // fin = cuándo terminó el bono; limite = fin + 7 días (ahí pasa a contar como perdida)

// Instante en que termina un bono; null si sigue en marcha, está esperando turno o un bono agotado aún está dentro de sus fechas.
function finDeBono(b: BonoPerdida, ahora: number): number | null {
  if (b.estado === "activo" || b.estado === "en_cola") return null;
  if (b.estado === "agotado" && b.caduca_en && new Date(b.caduca_en).getTime() > ahora) return null;
  return new Date(b.caduca_en ?? b.creado_en).getTime();
}
const inicioDeBono = (b: BonoPerdida) => new Date(b.activo_desde ?? b.creado_en).getTime();

// Las veces que esta persona pasó a perdida: cada bono que terminó y no tuvo relevo (otro bono en marcha o contratado) en los 7 días siguientes.
// Solo cuentan los que ya han cumplido esos 7 días.
export function eventosPerdida(bonos: BonoPerdida[], ahora: number): EventoPerdida[] {
  const eventos: EventoPerdida[] = [];
  for (const b of bonos) {
    const fin = finDeBono(b, ahora);
    if (fin === null) continue;
    const limite = fin + DIAS_PARA_PERDIDA * DIA;
    if (limite > ahora) continue;
    const relevo = bonos.some((c) => {
      if (c === b) return false;
      const finC = finDeBono(c, ahora);
      return (finC === null || finC > fin) && inicioDeBono(c) <= limite;
    });
    if (!relevo) eventos.push({ fin, limite });
  }
  return eventos;
}

// Números de factura: FS-2026-001 (simplificada), F-2026-001 (400 € o más), FR-2026-001 (rectificativa).
export type NumeroFactura = { serie: string; anio: number; numero: number };

export const textoNumeroFactura = (f: NumeroFactura): string => `${f.serie}-${f.anio}-${String(f.numero).padStart(3, "0")}`;

// Lee un número escrito a mano. Devuelve null si no tiene el formato SERIE-AAAA-NNN.
export function leerNumeroFactura(texto: string): NumeroFactura | null {
  const m = /^(FS|FR|F)-(\d{4})-(\d{1,6})$/i.exec(texto.trim().replace(/\s+/g, ""));
  if (!m) return null;
  const numero = Number(m[3]);
  if (numero < 1) return null;
  return { serie: m[1].toUpperCase(), anio: Number(m[2]), numero };
}

export type TipoFactura = "normal" | "rectificativa";
// Qué series admite cada tipo: una rectificativa siempre es FR; una normal, FS o F.
export const seriesDe = (tipo: TipoFactura): string[] => (tipo === "rectificativa" ? ["FR"] : ["FS", "F"]);

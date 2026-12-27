// Qué puede ver cada persona según lo que tenga. Sin base de datos, para poder probarlo.
// vigente: todo normal · retraso: un pago sin hacer, 7 días de margen · bloqueado: pasó el margen ·
// caducado: la tarifa terminó hace 7 días o menos (se ve, con un aviso, sin reservar) · no: ese apartado no sale.
export type Estado = "vigente" | "retraso" | "bloqueado" | "caducado" | "no";
export type Tarifa = { id: string; servicio: string; estado: string; caduca_en: string | null };
export type Plazo = { bono_id: string | null; vence_en: string | null };

export const MARGEN_DIAS = 7;

export function estadoDe(online: boolean, tarifas: Tarifa[], plazos: Plazo[], ahora: Date, hoy: string): Estado {
  const suyas = tarifas.filter((b) => (b.servicio === "online") === online && b.estado !== "anulado");
  const margen = MARGEN_DIAS * 864e5;
  const enVigor = suyas.filter((b) => b.estado !== "caducado" && (!b.caduca_en || Date.parse(b.caduca_en) > ahora.getTime()));
  if (enVigor.length) {
    // El pago atrasado más antiguo de las tarifas de este apartado.
    const ids = new Set(suyas.map((b) => b.id));
    const atrasado = plazos.filter((p) => p.bono_id && ids.has(p.bono_id) && p.vence_en && p.vence_en < hoy).map((p) => p.vence_en!).sort()[0];
    if (!atrasado) return "vigente";
    const dias = Math.round((Date.parse(hoy) - Date.parse(atrasado)) / 864e5);
    return dias > MARGEN_DIAS ? "bloqueado" : "retraso";
  }
  const reciente = suyas.some((b) => b.caduca_en && Date.parse(b.caduca_en) <= ahora.getTime() && ahora.getTime() - Date.parse(b.caduca_en) <= margen);
  return reciente ? "caducado" : "no";
}

export function aviso(e: Estado, en: boolean): string | null {
  if (e === "caducado") return en ? "Your plan has expired. Talk to Miriam to renew it." : "Tu tarifa ha caducado. Habla con Miriam para renovarla.";
  if (e === "retraso") return en ? "You have a payment overdue. Talk to Miriam so you do not lose access." : "Tienes un pago pendiente. Habla con Miriam para no perder el acceso.";
  if (e === "bloqueado") return en ? "You have a payment pending. Talk to Miriam to book again." : "Tienes un pago pendiente. Habla con Miriam para volver a reservar.";
  return null;
}

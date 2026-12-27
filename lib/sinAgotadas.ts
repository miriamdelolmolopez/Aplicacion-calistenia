// Una tarifa sin clases deja de enseñarse cuando ya hay otra nueva del mismo servicio (las clases sueltas no
// cuentan), o cuando además ha vencido y hay otra posterior.
type Basico = { estado: string; servicio: string; caduca_en?: string | null; tipos_bono?: { nombre: string } | null };

export function sinAgotadas<B extends Basico>(bonos: B[]): B[] {
  const ahora = Date.now();
  return bonos.filter((b) => b.estado !== "agotado" || !bonos.some((o) => o !== b && o.servicio === b.servicio && !o.tipos_bono?.nombre.startsWith("Regalo · ")
    && (o.estado === "activo" || o.estado === "en_cola" || (!!b.caduca_en && Date.parse(b.caduca_en) < ahora && (o.caduca_en ?? "") > b.caduca_en))));
}

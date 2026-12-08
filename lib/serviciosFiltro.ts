// Filtro por servicio de los informes. Va en la dirección (?servicios=grupal,online):
//  - sin el parámetro = todos los servicios
//  - "ninguno" = ninguno marcado
export type Servicio = "grupal" | "individual" | "online";

export const SERVICIOS_INFORME: { id: Servicio; texto: string }[] = [
  { id: "grupal", texto: "Clases grupales" },
  { id: "individual", texto: "Sesiones individuales" },
  { id: "online", texto: "Online" },
];

const VALIDOS = new Set<string>(SERVICIOS_INFORME.map((s) => s.id));

// null = sin filtro. Un servicio que la entrenadora no ofrece se ignora; si ya están todos los que ofrece, tampoco hay filtro.
export function leerFiltroServicios(valor: string | undefined, ofrecidos: Servicio[]): Servicio[] | null {
  if (!valor) return null;
  if (valor === "ninguno") return [];
  const elegidos = [...new Set(valor.split(",").filter((x): x is Servicio => VALIDOS.has(x) && ofrecidos.includes(x as Servicio)))];
  if (elegidos.length === 0) return null;
  return ofrecidos.every((o) => elegidos.includes(o)) ? null : elegidos;
}

export function textoFiltroServicios(filtro: Servicio[] | null): string {
  return filtro === null ? "" : filtro.length === 0 ? "&servicios=ninguno" : `&servicios=${filtro.join(",")}`;
}

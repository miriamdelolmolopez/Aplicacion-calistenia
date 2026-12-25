// Los servicios que se pueden filtrar en Informes. Salen solos de cada tipo de reserva (grupal o personal, presencial u online)
// y de cada tarifa (tipo de bono); no hay que rellenar nada a mano.
export const SERVICIOS: [string, string, string][] = [
  ["grupal_presencial", "Grupal presencial", "#2563eb"],
  ["personal_presencial", "Personal presencial", "#7c3aed"],
  ["grupal_online", "Grupal online", "#0d9488"],
  ["personal_online", "Personal online", "#e34948"],
  ["online", "Entreno online", "#eda100"],
];

// Los cuatro tipos de servicio con reservas (cada tipo de reserva pertenece a uno).
export const SERVICIOS_RESERVA: [string, string][] = [
  ["grupal_presencial", "Entrenamientos grupales presenciales"],
  ["personal_presencial", "Entrenamientos presenciales 1-1"],
  ["personal_online", "Entrenamiento online 1-1"],
  ["grupal_online", "Entrenamiento online grupal"],
];

export const nombreServicio = (k: string) => SERVICIOS.find(([v]) => v === k)?.[1] ?? "Otros";
export const colorServicio = (k: string) => SERVICIOS.find(([v]) => v === k)?.[2] ?? "#8a8f98";

// Una sesión de clase: «grupal»/«individual» del tipo de reserva y modalidad de la propia sesión.
export const servicioDeSesion = (servicio: string | null | undefined, modalidad: string | null | undefined) =>
  `${servicio === "individual" ? "personal" : "grupal"}_${modalidad === "online" ? "online" : "presencial"}`;

// Una tarifa (tipo de bono).
export const servicioDeTarifa = (servicio: string | null | undefined) =>
  servicio === "online" ? "online" : servicio === "individual" ? "personal_presencial" : servicio === "grupal" ? "grupal_presencial" : "otros";

// Mensaje de WhatsApp ya escrito. El teléfono sin signos; si son 9 cifras se supone que es de España.
export function whatsapp(tel: string | null | undefined, mensaje: string) {
  const d = (tel ?? "").replace(/\D/g, "");
  if (d.length < 9) return undefined;
  const n = d.length === 9 ? `34${d}` : d.replace(/^00/, "");
  return `https://wa.me/${n}?text=${encodeURIComponent(mensaje)}`;
}

const PAISES: [string, string][] = [["34", "España"], ["44", "Reino Unido"], ["49", "Alemania"], ["33", "Francia"], ["351", "Portugal"], ["39", "Italia"], ["1", "EE. UU."], ["212", "Marruecos"], ["31", "Países Bajos"], ["32", "Bélgica"], ["41", "Suiza"], ["46", "Suecia"], ["353", "Irlanda"]];
export function paisDeTelefono(tel: string | null | undefined) {
  const d = (tel ?? "").replace(/\D/g, "");
  if (!d) return null;
  if (d.length <= 9) return "España";
  const s = d.replace(/^00/, "");
  return PAISES.find(([p]) => s.startsWith(p))?.[1] ?? "Otros";
}

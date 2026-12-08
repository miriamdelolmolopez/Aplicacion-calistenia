// «Compartir en el chat»: desde cualquier tarjeta se puede mandar al chat de la ficha una referencia (un entreno, un hábito, un ejercicio…)
// para comentarla con la persona. El chat la enseña como una cita encima de la caja de escribir y la añade al mensaje al enviarlo.
export const EVENTO_COMPARTIR = "kalia-compartir-en-chat";
export type CitaChat = { titulo: string; detalle: string };

export function compartirEnChat(cita: CitaChat) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<CitaChat>(EVENTO_COMPARTIR, { detail: cita }));
}

// Texto del estado de una persona en el chat. «En línea» = se la ha visto hace menos de 2 minutos y medio.
export const enLinea = (visto?: string | null) => !!visto && Date.now() - new Date(visto).getTime() < 150_000;

export function textoEstado(visto?: string | null): string {
  if (!visto) return "";
  if (enLinea(visto)) return "En línea";
  const min = Math.max(1, Math.round((Date.now() - new Date(visto).getTime()) / 60_000));
  if (min < 60) return `Última conexión hace ${min} min`;
  const horas = Math.round(min / 60);
  if (horas < 24) return `Última conexión hace ${horas} h`;
  const dias = Math.round(horas / 24);
  return `Última conexión hace ${dias} ${dias === 1 ? "día" : "días"}`;
}

const AUTOMATICOS = ["azul", "verde", "lila", "rosa", "ambar", "turquesa", "rojo"];

// El color elegido o, si no se ha elegido, uno fijo según la propia cosa (así no salen todas iguales).
export function colorAutomatico(x?: { id: string; color?: string } | null): string {
  if (!x) return "gris";
  return x.color || AUTOMATICOS[[...x.id].reduce((a, c) => a + c.charCodeAt(0), 0) % AUTOMATICOS.length];
}

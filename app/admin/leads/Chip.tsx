import estilos from "./leads.module.css";
import { colorDe, type ItemColor } from "./tipos";

// Una etiqueta o un tipo de lead, con su color.
export default function Chip({ item }: { item: Pick<ItemColor, "nombre" | "color"> }) {
  const c = colorDe(item.color);
  return (
    <span className={estilos.chip} style={{ "--c": c.fg, color: c.fg, background: `color-mix(in srgb, ${c.fg} 14%, var(--blanco))`, borderColor: "transparent" } as React.CSSProperties}>
      {item.nombre}
    </span>
  );
}

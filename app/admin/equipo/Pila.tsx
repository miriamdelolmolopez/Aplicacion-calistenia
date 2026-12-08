import Avatar from "../../Avatar";
import e from "./equipo.module.css";

// Caras apiladas (como mucho cuatro) y cuántas son.
export default function Pila({ personas, uno, varios }: { personas: { id: string; nombre: string; foto?: string | null }[]; uno: string; varios: string }) {
  return (
    <span className={e.pila} title={personas.map((p) => p.nombre).join(", ")}>
      {personas.slice(0, 4).map((p) => (
        <Avatar key={p.id} nombre={p.nombre} url={p.foto} tamano={26} />
      ))}
      <em>
        {personas.length} {personas.length === 1 ? uno : varios}
      </em>
    </span>
  );
}

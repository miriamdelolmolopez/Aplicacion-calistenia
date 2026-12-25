import Ordenable from "../Ordenar";
// Filas del historial de cambios: quién, qué, a quién y cuándo.
export type Cambio = { id: number; creado_en: string; autor: string; accion: string; cliente: string; detalle: string };

const cuando = (d: string) => new Date(d).toLocaleString("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default function ListaCambios({ cambios }: { cambios: Cambio[] }) {
  if (!cambios.length) return <p><small>Todavía no hay cambios apuntados.</small></p>;
  return (
    <Ordenable clase="">
      {cambios.map((c) => (
        <div className="pers" key={c.id}>
          <span className="n">
            <b>{c.autor}</b> · {c.accion}
            <small style={{ display: "block" }}>{[c.cliente, c.detalle].filter(Boolean).join(" · ")}</small>
            <small style={{ display: "block" }}>{cuando(c.creado_en)}</small>
          </span>
        </div>
      ))}
    </Ordenable>
  );
}

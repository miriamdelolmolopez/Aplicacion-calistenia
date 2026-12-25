import Link from "next/link";

// Filtro «Desde / Hasta» de los pagos, siempre a la vista.
export default function Fechas({ desde, hasta, ocultos, quitar }: { desde: string; hasta: string; ocultos?: Record<string, string>; quitar: string }) {
  return (
    <form className="fechas" key={`${desde}|${hasta}`}>
      {Object.entries(ocultos ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <label className="c">Desde<input type="date" name="desde" defaultValue={desde} /></label>
      <label className="c">Hasta<input type="date" name="hasta" defaultValue={hasta} /></label>
      <button className="b x">Filtrar</button>
      {(desde || hasta) && <Link className="atras" href={quitar}>Quitar fechas</Link>}
    </form>
  );
}

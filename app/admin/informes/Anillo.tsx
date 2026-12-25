// Gráfica de anillo: el dibujo y, al lado, cada parte con su nombre y su cifra.
export type Parte = { t: string; v: number; color: string; txt?: string };

export default function Anillo({ titulo, centro, partes }: { titulo: string; centro: string; partes: Parte[] }) {
  const total = partes.reduce((x, p) => x + p.v, 0);
  const visibles = partes.filter((p) => p.v > 0);
  const hueco = visibles.length > 1 ? 0.8 : 0;
  const desde0 = 0;
  return (
    <figure className="tarj anillo">
      <figcaption>{titulo}</figcaption>
      <svg viewBox="0 0 42 42" role="img" aria-label={`${titulo}: ${partes.map((p) => `${p.t} ${p.txt ?? p.v}`).join(", ")}`}>
        <circle cx="21" cy="21" r="15.9155" fill="none" stroke="#e8eaee" strokeWidth="5" />
        {visibles.map((p, i) => {
          const largo = (p.v / total) * 100;
          const inicio = visibles.slice(0, i).reduce((n, x) => n + (x.v / total) * 100, desde0);
          return (
            <circle key={p.t} cx="21" cy="21" r="15.9155" fill="none" stroke={p.color} strokeWidth="5" strokeDasharray={`${Math.max(0.5, largo - hueco)} ${100 - Math.max(0.5, largo - hueco)}`} strokeDashoffset={25 - inicio}>
              <title>{`${p.t}: ${p.txt ?? p.v} (${Math.round(largo)} %)`}</title>
            </circle>
          );
        })}
        <text x="21" y="22.5" textAnchor="middle" fontSize={centro.length > 6 ? 4.2 : 5.5} fontWeight="700" fill="#17181a">{centro}</text>
      </svg>
      <ul>
        {partes.map((p) => <li key={p.t}><i style={{ background: p.color }} />{p.t}<b>{p.txt ?? p.v}</b></li>)}
        {!partes.length && <li>Sin datos en este periodo</li>}
      </ul>
    </figure>
  );
}

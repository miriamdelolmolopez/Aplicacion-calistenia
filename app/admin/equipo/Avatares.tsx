// Círculos con iniciales y cuántos son.
export default function Avatares({ nombres, uno, varios }: { nombres: string[]; uno: string; varios: string }) {
  const ini = (n: string) => n.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
  return (
    <span className="avs">
      {nombres.slice(0, 4).map((n, i) => <i key={i} title={n}>{ini(n)}</i>)}
      <span>{nombres.length} {nombres.length === 1 ? uno : varios}</span>
    </span>
  );
}

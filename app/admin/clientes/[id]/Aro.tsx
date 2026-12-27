// Anillo de una tarifa: clases hechas, perdidas (cancelada tarde o no vino) y las que faltan.
export default function Aro({ hechas, perdidas, total }: { hechas: number; perdidas: number; total: number }) {
  const r = 42, largo = 2 * Math.PI * r, t = Math.max(1, total);
  const tramo = (desde: number, n: number, color: string) => n > 0 && <circle cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth="11" strokeDasharray={`${(n / t) * largo} ${largo}`} strokeDashoffset={-(desde / t) * largo} />;
  return (
    <svg className="aro" viewBox="0 0 100 100" role="img" aria-label={`${hechas} de ${total} clases hechas`}>
      <g transform="rotate(-90 50 50)">
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--ln)" strokeWidth="11" />
        {tramo(0, hechas, "var(--az)")}
        {tramo(hechas, perdidas, "#f59e0b")}
      </g>
      <text x="50" y="50" textAnchor="middle" fontSize="24" fontWeight="700" fill="currentColor">{hechas}</text>
      <text x="50" y="68" textAnchor="middle" fontSize="11" fill="var(--gr)">de {total}</text>
    </svg>
  );
}

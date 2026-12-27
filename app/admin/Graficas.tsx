import type { ReactNode } from "react";

const CORTOS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sept", "Oct", "Nov", "Dic"];

// Los 12 meses que acaban en el de «hoy», como «AAAA-MM».
export const ultimos12 = (hoy: string) => Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(Number(hoy.slice(0, 4)), Number(hoy.slice(5, 7)) - 12 + i, 1)).toISOString().slice(0, 7));

export function Bloque({ titulo, nota, children }: { titulo: string; nota?: ReactNode; children: ReactNode }) {
  return <section><h3>{titulo}</h3>{nota && <small>{nota}</small>}{children}</section>;
}

export function PorMes({ meses, valores, texto = (n: number) => String(n) }: { meses: string[]; valores: (number | null)[]; texto?: (n: number) => string }) {
  const tope = Math.max(1, ...valores.map((v) => v ?? 0));
  return (
    <div className="g-meses">
      {meses.map((m, i) => (
        <div key={m} title={`${CORTOS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}: ${valores[i] === null ? "sin datos" : texto(valores[i]!)}`}>
          <small>{valores[i] === null ? "–" : texto(valores[i]!)}</small>
          <span>{!!valores[i] && <i style={{ height: `${(valores[i]! / tope) * 100}%` }} />}</span>
          <small>{CORTOS[Number(m.slice(5)) - 1]}</small>
        </div>
      ))}
    </div>
  );
}

export function PorTipo({ filas }: { filas: { texto: string; n: number; color?: string }[] }) {
  const tope = Math.max(1, ...filas.map((f) => f.n));
  if (!filas.length) return <p><small>Sin datos todavía.</small></p>;
  return (
    <div className="g-filas">
      {filas.map((f) => (
        <div key={f.texto} title={`${f.texto}: ${f.n}`}><span>{f.texto}</span><span><i style={{ width: `${(f.n / tope) * 100}%`, background: f.color }} /></span><b>{f.n}</b></div>
      ))}
    </div>
  );
}

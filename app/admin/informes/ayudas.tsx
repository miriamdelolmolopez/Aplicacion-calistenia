import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { PersonaLinea } from "@/lib/informes";
import b from "../../inicio/bento.module.css";
import IconoBento, { type NombreIconoBento } from "../../inicio/IconoBento";
import i from "./bentoInformes.module.css";

// Piezas de servidor que comparten las pestañas de Informes (etiquetas, barras, listas de personas y subidas o bajadas).

export const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export const num = (n: number, dec = 0) => n.toLocaleString("es-ES", { minimumFractionDigits: dec, maximumFractionDigits: dec });
export const eur = (centimos: number) => `${num(centimos / 100, centimos % 100 === 0 ? 0 : 2)} €`;
export const mesTxt = (m: string) => `${MESES_CORTOS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
export const iniciales = (n: string) => {
  const p = n.trim().split(/\s+/).filter(Boolean);
  if (p.length === 0) return "?";
  return ((p[0][0] ?? "") + (p.length > 1 ? (p[1][0] ?? "") : (p[0][1] ?? ""))).toUpperCase();
};

// Subida o bajada frente a otro periodo: verde si mejora, rojo si empeora (al revés cuando subir es malo).
export function Delta({ actual, antes, etiqueta, subeBueno = true }: { actual: number; antes: number; etiqueta: string; subeBueno?: boolean }) {
  if (antes <= 0) return <span className={b.peq}>{etiqueta}: sin datos</span>;
  const pct = Math.round(((actual - antes) / antes) * 100);
  if (pct === 0) return <span className={b.peq}>0 % {etiqueta}</span>;
  const bueno = pct > 0 === subeBueno;
  return (
    <span className={b.peq}>
      <span className={`${b.delta} ${bueno ? b.up : b.down}`}>
        {pct > 0 ? "+" : ""}
        {pct} %
      </span>{" "}
      {etiqueta}
    </span>
  );
}
// Cambio frente al mes anterior, sacado de la serie mes a mes.
export const frenteAlMes = (serie: { d: number[] } | undefined, subeBueno = true) => {
  const d = serie?.d ?? [];
  return d.length >= 2 ? <Delta actual={d[d.length - 1]} antes={d[d.length - 2]} etiqueta="vs mes anterior" subeBueno={subeBueno} /> : null;
};

export function Eti({ ico, children, n }: { ico: NombreIconoBento; children: ReactNode; n?: number }) {
  return (
    <span className={b.eti}>
      <span className={b.ic}>
        <IconoBento n={ico} />
      </span>
      {children}
      {n !== undefined && <span className={i.nPill}>{n}</span>}
    </span>
  );
}

export function FilasBarra({ filas, formato = String }: { filas: { texto: string; valor: number }[]; formato?: (n: number) => string }) {
  const mx = Math.max(1, ...filas.map((f) => f.valor));
  return (
    <div className={i.barraF}>
      {filas.map((f) => (
        <div key={f.texto} style={{ display: "contents" }}>
          <div>
            <span>{f.texto}</span>
            <b>{formato(f.valor)}</b>
          </div>
          <div className={i.pistaF}>
            <i style={{ width: `${Math.round((f.valor / mx) * 100)}%` } as CSSProperties} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ListaPersonas({ filas, vacio, ruta = "/admin/usuarios" }: { filas: { id: string; nombre: string; detalle: string; pill?: string; urgente?: boolean; hoy?: boolean }[]; vacio: string; ruta?: string }) {
  if (filas.length === 0) return <p className={i.vacio}>{vacio}</p>;
  return (
    <div className={i.lista}>
      {filas.map((f, n) => (
        <Link key={`${f.id}-${n}`} href={`${ruta}/${f.id}`} className={i.fila}>
          <span className={b.circ} style={{ width: 38, height: 38, fontSize: 14 }}>
            {iniciales(f.nombre)}
          </span>
          <span className="tx" style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
            <b style={{ fontWeight: 600 }}>{f.nombre}</b>
            <small>{f.detalle}</small>
          </span>
          {f.pill && (
            <span className={`${b.dias} ${f.urgente ? b.u : ""}`} style={f.hoy ? { color: "var(--acento)", borderColor: "var(--acento)" } : undefined}>
              {f.pill}
            </span>
          )}
        </Link>
      ))}
    </div>
  );
}

export function TarjetaLista({ titulo, ico, n, ancho, children }: { titulo: string; ico: NombreIconoBento; n: number; ancho: "s2" | "s4"; children: ReactNode }) {
  return (
    <section className={`${b.t} ${b[ancho]}`}>
      <Eti ico={ico} n={n}>
        {titulo}
      </Eti>
      {children}
    </section>
  );
}

export const personas = (l: PersonaLinea[]) => l.map((p) => ({ id: p.id, nombre: p.nombre, detalle: p.detalle }));


export function Pendiente({ ico, titulo, texto, ancho }: { ico: NombreIconoBento; titulo: string; texto: string; ancho?: "s2" | "s4" }) {
  return (
    <section className={`${b.t} ${i.pendiente} ${ancho ? b[ancho] : ""}`}>
      <span className={b.eti}>
        <span className={b.ic}>
          <IconoBento n={ico} />
        </span>
        {titulo}
        <span className={i.etqPend}>Pendiente de dato</span>
      </span>
      <p className={b.peq} style={{ fontSize: "0.9rem" }}>
        {texto}
      </p>
    </section>
  );
}


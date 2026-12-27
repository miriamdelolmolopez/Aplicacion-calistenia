import Link from "next/link";
import type { ReactNode } from "react";

export function Lista({ children, vacio = "Nada por aquí" }: { children?: ReactNode; vacio?: string }) {
  const hay = Array.isArray(children) ? children.flat().some(Boolean) : !!children;
  return <div className="lista">{hay ? children : <div className="fila"><small>{vacio}</small></div>}</div>;
}

export function Fila({ t, s, d, href }: { t: ReactNode; s?: ReactNode; d?: ReactNode; href?: string }) {
  const dentro = (
    <>
      <div><b>{t}</b>{s ? <small>{s}</small> : null}</div>
      {d}
    </>
  );
  return href ? <Link className="fila" href={href}>{dentro}<span className="gris">›</span></Link> : <div className="fila">{dentro}</div>;
}

// Tarjeta que se abre al pulsarla y, a la derecha, ⋮ con sus opciones (children).
export function Tarjeta({ href, t, s, extra, menu = true, children }: { href: string; t: ReactNode; s?: ReactNode; extra?: ReactNode; menu?: boolean; children?: ReactNode }) {
  return (
    <div className="pers" data-busca="">
      <Link href={href} style={{ flex: 1, minWidth: 0 }}>
        <b style={{ display: "block" }}>{t}</b>
        {s ? <small style={{ display: "block", color: "var(--gr)" }}>{s}</small> : null}
        {extra ? <span className="chips-t">{extra}</span> : null}
      </Link>
      {menu ? <details className="mn"><summary aria-label="Opciones">⋮</summary><div>{children}</div></details> : <span className="gris" title="No se puede cambiar">🔒</span>}
    </div>
  );
}

// Un dibujo por pestaña (según su nombre interno); si no tiene, el de lista.
const PESA = "M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12";
const CAL = "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4";
const RELOJ = "M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4l3 2";
const ETIQUETA = "M4 4h7l9 9-7 7-9-9zM8.5 8.5h.01";
const GENTE = "M9 5a3 3 0 100 6 3 3 0 000-6zM2 20c1-4 4-5 7-5s6 1 7 5M16 5a3 3 0 010 6M18 15c2 .6 3.4 2 4 5";
const TARJETA = "M3 6h18v12H3zM3 10h18M6 15h4";
const ICONOS: Record<string, string> = {
  lista: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  rutinas: PESA, ejercicios: PESA, m: PESA, entrenos: PESA, sesiones: RELOJ, historial: RELOJ, h: RELOJ, secciones: ETIQUETA,
  reservas: CAL, res: CAL, mias: CAL, horarios: CAL, fijos: ETIQUETA,
  clientes: GENTE, miembros: GENTE, roles: ETIQUETA, pagos: TARJETA, ingresos: TARJETA, formas: TARJETA, descuentos: ETIQUETA, tarifas: ETIQUETA,
  resumen: "M4 20h16M7 16v-5M12 16V6M17 16v-8",
  datos: "M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c1-4 5-6 8-6s7 2 8 6",
  ubicaciones: "M12 21s7-6 7-11a7 7 0 10-14 0c0 5 7 11 7 11zM12 8a2 2 0 100 4 2 2 0 000-4z",
};

export function Pestanas({ items, actual, numeros = {} }: { items: [string, string, string][]; actual: string; numeros?: Record<string, number> }) {
  return (
    <div className="tabs">
      {items.map(([v, texto, href]) => <Link key={v} href={href} aria-current={v === actual ? "page" : undefined}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONOS[v] ?? ICONOS.lista} /></svg>{texto}{!!numeros[v] && <i className="cuenta-lead">{numeros[v]}</i>}</Link>)}
    </div>
  );
}

export function Atras({ href, t = "Volver" }: { href: string; t?: string }) {
  return <Link className="atras" href={href}>‹ {t}</Link>;
}

export function Semana({ dias, actual, href, en }: { dias: string[]; actual: string; href: (d: string) => string; en?: boolean }) {
  const letras = en ? "MTWTFSS" : "LMXJVSD";
  return (
    <div className="dias">
      {dias.map((d, i) => <Link key={d} href={href(d)} aria-current={d === actual ? "date" : undefined}>{letras[i % 7]}<b>{Number(d.slice(8))}</b></Link>)}
    </div>
  );
}

export function Campo({ n, t, v, type = "text", req, ...r }: { n: string; t: string; v?: string | number | null; type?: string; req?: boolean; min?: number; max?: number; step?: string; maxLength?: number; placeholder?: string }) {
  return <label className="c">{t}<input name={n} type={type} defaultValue={v ?? ""} required={req} {...r} /></label>;
}

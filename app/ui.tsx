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

export function Pestanas({ items, actual }: { items: [string, string, string][]; actual: string }) {
  return (
    <div className="tabs">
      {items.map(([v, texto, href]) => <Link key={v} href={href} aria-current={v === actual ? "page" : undefined}>{texto}</Link>)}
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

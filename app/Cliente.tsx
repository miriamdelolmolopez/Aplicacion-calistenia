"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

// Botón de formulario: se desactiva mientras guarda y puede pedir confirmación antes.
export function Boton({ children, clase = "b", confirma, name, value, etiqueta }: { children: ReactNode; clase?: string; confirma?: string; name?: string; value?: string; etiqueta?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={clase} name={name} value={value} aria-label={etiqueta} disabled={pending} onClick={(e) => { if (confirma && !window.confirm(confirma)) e.preventDefault(); }}>
      {children}
    </button>
  );
}

// El aviso corto que llega en la dirección (?m=) desaparece solo.
export function Aviso() {
  const m = useSearchParams().get("m");
  const ruta = usePathname();
  const router = useRouter();
  const [ver, setVer] = useState<string | null>(null);
  useEffect(() => {
    if (!m) return;
    setVer(m);
    const p = new URLSearchParams(window.location.search);
    p.delete("m");
    router.replace(ruta + (p.size ? "?" + p : ""), { scroll: false });
  }, [m, ruta, router]);
  useEffect(() => {
    if (!ver) return;
    const t = setTimeout(() => setVer(null), 3500);
    return () => clearTimeout(t);
  }, [ver]);
  return ver ? <div className="aviso" role="status">{ver}</div> : null;
}

const I: Record<string, string> = {
  casa: "M4 11l8-7 8 7M6 10v10h12V10M10 20v-6h4v6",
  cal: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  iman: "M6 4.5v9a6 6 0 0012 0v-9h-4v9a2 2 0 01-4 0v-9zM6 8.5h4M14 8.5h4",
  tarj: "M3 6h18v12H3zM3 10h18M6 15h4",
  pesa: "M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12",
  saco: "M9 3h6l-2 4h-2zM11 7c-4 2-6.500 6-6.500 9.500S7 21 12 21s7.500-1 7.500-4.500S17 9 13 7zM14.200 12.300c-2-1.200-4.200.200-4.200 2.500s2.200 3.700 4.200 2.500M8.800 14h3.500M8.800 15.800h3.500",
  bolsa: "M5 8h14l-1 12H6zM9 8a3 3 0 016 0",
  rayo: "M13 3L5 14h6l-1 7 8-11h-6z",
  yo: "M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c1-4 5-6 8-6s7 2 8 6",
  gente: "M9 5a3 3 0 100 6 3 3 0 000-6zM2 20c1-4 4-5 7-5s6 1 7 5M16 5a3 3 0 010 6M18 15c2 .6 3.4 2 4 5",
  graf: "M4 20h16M7 16v-5M12 16V6M17 16v-8",
  mas: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  aj: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4",
};

export function Campana({ n, etiqueta }: { n: number; etiqueta: string }) {
  const ruta = usePathname();
  if (ruta.startsWith("/entreno/") || ruta === "/avisos" || ruta === "/firmar" || ruta.startsWith("/oferta") || ["/", "/entrar", "/registro"].includes(ruta) || ruta.startsWith("/legal")) return null;
  return (
    <a className="campana" href="/avisos" aria-label={n ? `${etiqueta}: ${n}` : etiqueta}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4" /></svg>
      {n > 0 && <i>{n > 9 ? "9+" : n}</i>}
    </a>
  );
}

// Cuarto dato opcional: "pc" = solo en el menú lateral del ordenador; "movil" = solo en la barra del móvil.
export function Menu({ items, numeros = {}, destinos = {} }: { items: [string, string, string, ("pc" | "movil")?][]; numeros?: Record<string, number>; destinos?: Record<string, string> }) {
  const ruta = usePathname();
  // Mientras se entrena o se firma no hay menú: hay que terminar o salir.
  if (ruta.startsWith("/entreno/") || ruta === "/firmar" || ruta.startsWith("/oferta")) return null;
  return (
    <nav className="menu">
      {items.map(([href, texto, icono, modo]) => (
        <a key={href} href={(numeros[href] && destinos[href]) || href} className={modo} aria-current={ruta === href || ruta.startsWith(href + "/") || (modo === "movil" && ["/admin/leads", "/admin/entreno", "/admin/tarifas", "/admin/pagos", "/admin/informes", "/admin/automatizaciones", "/admin/perfil", "/admin/equipo"].some((r) => ruta.startsWith(r))) ? "page" : undefined}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={I[icono]} /></svg>
          {texto}
          {!!numeros[href] && <i className="cuenta">{numeros[href]}</i>}
        </a>
      ))}
    </nav>
  );
}

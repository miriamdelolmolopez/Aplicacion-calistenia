"use client";

import { useEffect, useRef, useState } from "react";
import s from "./calendarioRango.module.css";

const DIAS = ["L", "M", "X", "J", "V", "S", "D"];
const clave = (a: number, m: number, d: number) => `${a}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
export const fechaCorta = (dia: string) => new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${dia}T12:00:00Z`));

// Calendario para elegir un periodo: se pulsa el día de inicio y luego el de final; con las flechas se cambia de mes.
export default function CalendarioRango({ elegido, alElegir }: { elegido: { desde: string; hasta: string } | null; alElegir: (desde: string, hasta: string) => void }) {
  const [abierto, setAbierto] = useState(false);
  const hoy = new Date();
  const hoyClave = clave(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const [vista, setVista] = useState({ a: hoy.getFullYear(), m: hoy.getMonth() });
  const [inicio, setInicio] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const caja = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false);
    };
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setAbierto(false);
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierto]);

  const mover = (n: number) => {
    const d = new Date(vista.a, vista.m + n, 1);
    setVista({ a: d.getFullYear(), m: d.getMonth() });
  };
  const huecos = (new Date(vista.a, vista.m, 1).getDay() + 6) % 7;
  const dias = new Date(vista.a, vista.m + 1, 0).getDate();
  // Lo que se pinta: el periodo que se está eligiendo o, si no, el ya elegido.
  const desde = inicio ?? elegido?.desde ?? null;
  const hasta = inicio ? (sobre && sobre >= inicio ? sobre : inicio) : (elegido?.hasta ?? null);

  const pulsar = (dia: string) => {
    if (!inicio) {
      setInicio(dia);
      return;
    }
    const [a, b] = dia < inicio ? [dia, inicio] : [inicio, dia];
    setInicio(null);
    setSobre(null);
    setAbierto(false);
    alElegir(a, b);
  };

  return (
    <div className={s.caja} ref={caja}>
      <button
        type="button"
        className={`${s.boton} ${elegido ? s.botonActivo : ""}`}
        aria-expanded={abierto}
        aria-haspopup="dialog"
        onClick={() => {
          setInicio(null);
          setAbierto(!abierto);
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="5" width="18" height="16" rx="3" />
          <path d="M8 3v4M16 3v4M3 10h18" />
        </svg>
        {elegido ? `${fechaCorta(elegido.desde)} – ${fechaCorta(elegido.hasta)}` : "Elegir fechas"}
      </button>
      {abierto && (
        <div className={s.panel} role="dialog" aria-label="Elegir fechas">
          <div className={s.cabecera}>
            <button type="button" className={s.flecha} onClick={() => mover(-1)} aria-label="Mes anterior">
              ‹
            </button>
            <strong>{new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric" }).format(new Date(vista.a, vista.m, 1))}</strong>
            <button type="button" className={s.flecha} onClick={() => mover(1)} aria-label="Mes siguiente">
              ›
            </button>
          </div>
          <div className={s.rejilla}>
            {DIAS.map((d) => (
              <span key={d} className={s.semana} aria-hidden="true">
                {d}
              </span>
            ))}
            {Array.from({ length: huecos }, (_, i) => (
              <span key={`h${i}`} />
            ))}
            {Array.from({ length: dias }, (_, i) => {
              const dia = clave(vista.a, vista.m, i + 1);
              const extremo = dia === desde || dia === hasta;
              const dentro = !!desde && !!hasta && dia > desde && dia < hasta;
              return (
                <button key={dia} type="button" disabled={dia > hoyClave} className={`${s.dia} ${dentro ? s.dentro : ""} ${extremo ? s.extremo : ""}`} onClick={() => pulsar(dia)} onMouseEnter={() => setSobre(dia)} aria-label={fechaCorta(dia)} aria-pressed={extremo}>
                  {i + 1}
                </button>
              );
            })}
          </div>
          <p className={s.ayuda}>{inicio ? "Ahora pulsa el día final." : "Pulsa el día de inicio."}</p>
        </div>
      )}
    </div>
  );
}

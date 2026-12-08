"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import IconoBento from "../../inicio/IconoBento";
import type { Servicio } from "@/lib/serviciosFiltro";
import i from "./bentoInformes.module.css";

// Botón «Filtros»: abre una ventanita pequeña (sin mover la página) para elegir qué servicios se ven en todos los informes.
export default function FiltrosInforme({ ofrecidos, elegidos }: { ofrecidos: { id: Servicio; texto: string }[]; elegidos: Servicio[] }) {
  const [abierto, setAbierto] = useState(false);
  const [pendiente, empezar] = useTransition();
  const caja = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const ruta = usePathname();
  const parametros = useSearchParams();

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

  function aplicar(nuevos: Servicio[]) {
    const p = new URLSearchParams(parametros.toString());
    if (nuevos.length === ofrecidos.length) p.delete("servicios");
    else p.set("servicios", nuevos.length === 0 ? "ninguno" : nuevos.join(","));
    empezar(() => router.replace(`${ruta}?${p.toString()}`, { scroll: false }));
  }
  const alternar = (id: Servicio) => aplicar(elegidos.includes(id) ? elegidos.filter((x) => x !== id) : [...elegidos, id]);
  const filtrado = elegidos.length < ofrecidos.length;

  return (
    <div className={i.filtroCaja} ref={caja}>
      <button type="button" className={i.filtroBtn} aria-expanded={abierto} aria-controls="panel-filtros" onClick={() => setAbierto(!abierto)}>
        <svg data-i="" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 5h18M6 12h12M10 19h4" />
        </svg>
        Filtros
        {filtrado && (
          <small className={i.cuenta}>
            {elegidos.length}/{ofrecidos.length}
          </small>
        )}
      </button>
      {abierto && (
        <div className={i.panelF} id="panel-filtros" role="dialog" aria-label="Filtros" aria-busy={pendiente}>
          <div className={i.cabF}>
            <b>Qué quieres ver</b>
            <span className={i.accF}>
              <button type="button" onClick={() => aplicar(ofrecidos.map((o) => o.id))}>
                Todo
              </button>
              <button type="button" onClick={() => aplicar([])}>
                Nada
              </button>
            </span>
          </div>
          <div className={i.chipsF}>
            {ofrecidos.map((o) => (
              <button key={o.id} type="button" className={i.chipF} aria-pressed={elegidos.includes(o.id)} onClick={() => alternar(o.id)}>
                <IconoBento n="ok" s={12} />
                {o.texto}
              </button>
            ))}
          </div>
          <p className={i.notaF}>Solo salen los servicios que ofreces. Las cifras de todas las pestañas se ajustan a lo marcado.</p>
        </div>
      )}
    </div>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import IconoBento, { type NombreIconoBento } from "../../inicio/IconoBento";
import i from "./bentoInformes.module.css";

export type OpcionSegmentada = { id: string; texto: string; icono?: NombreIconoBento; href?: string };

// Selector con varias opciones (Atletas / Pagos / Cumpleaños, Líneas / Columnas…). La pastilla de la opción elegida
// se desliza suavemente hasta la nueva. Las opciones con «href» son enlaces; las demás, botones que avisan con onElegir.
export default function Segmentado({ opciones, activo, onElegir, etiqueta, acento = false }: { opciones: OpcionSegmentada[]; activo: string; onElegir?: (id: string) => void; etiqueta: string; acento?: boolean }) {
  const [elegido, setElegido] = useState(activo);
  const caja = useRef<HTMLDivElement>(null);
  const pastilla = useRef<HTMLSpanElement>(null);
  const anterior = useRef<{ left: number; width: number } | null>(null);

  // Si la página cambia la opción activa (por ejemplo al terminar de cargar), se sigue a ella.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setElegido(activo);
  }, [activo]);

  useEffect(() => {
    const c = caja.current;
    const p = pastilla.current;
    if (!c || !p) return;
    const poner = (animar: boolean) => {
      const b = c.querySelector<HTMLElement>('[data-activa="true"]');
      if (!b) return;
      const n = { left: b.offsetLeft, width: b.offsetWidth };
      const a = anterior.current;
      p.style.left = `${n.left}px`;
      p.style.width = `${n.width}px`;
      p.style.opacity = "1";
      const quieta = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (animar && a && !quieta && (a.left !== n.left || a.width !== n.width) && typeof p.animate === "function") {
        p.animate([{ left: `${a.left}px`, width: `${a.width}px` }, { left: `${n.left}px`, width: `${n.width}px` }], { duration: 210, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)", fill: "both" });
      }
      anterior.current = n;
    };
    poner(true);
    // Si cambia el ancho (letra que termina de cargar, pantalla), se recoloca sin animación.
    const ro = new ResizeObserver(() => poner(false));
    ro.observe(c);
    return () => ro.disconnect();
  }, [elegido]);

  return (
    <div className={i.seg} ref={caja} role="group" aria-label={etiqueta}>
      <span className={i.pastillaSeg} ref={pastilla} aria-hidden="true" />
      {opciones.map((o) => {
        const contenido = (
          <>
            {o.icono && <IconoBento n={o.icono} s={16} />}
            {o.texto}
          </>
        );
        const comunes = { className: `${i.segOpcion} ${acento ? i.segAcento : ""}`, "data-activa": elegido === o.id ? "true" : "false" } as const;
        return o.href ? (
          <Link key={o.id} href={o.href} {...comunes} aria-current={elegido === o.id ? "page" : undefined} onClick={() => setElegido(o.id)}>
            {contenido}
          </Link>
        ) : (
          <button
            key={o.id}
            type="button"
            {...comunes}
            aria-pressed={elegido === o.id}
            onClick={() => {
              setElegido(o.id);
              onElegir?.(o.id);
            }}
          >
            {contenido}
          </button>
        );
      })}
    </div>
  );
}

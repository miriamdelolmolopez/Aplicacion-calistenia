"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import IconoBento from "../../inicio/IconoBento";
import { PERIODOS } from "@/lib/periodos";
import i from "./bentoInformes.module.css";

// Selector del periodo (y fechas a mano). Cambia la dirección y la página se vuelve a calcular.
export default function SelectorPeriodo({ periodo, desde, hasta }: { periodo: string; desde: string; hasta: string }) {
  const router = useRouter();
  const ruta = usePathname();
  const parametros = useSearchParams();
  const [, empezar] = useTransition();
  const [abierto, setAbierto] = useState(periodo === "personalizado");
  const [d, setD] = useState(desde);
  const [h, setH] = useState(hasta);

  function ir(cambios: Record<string, string | null>) {
    const p = new URLSearchParams(parametros.toString());
    for (const [k, v] of Object.entries(cambios)) {
      if (v === null) p.delete(k);
      else p.set(k, v);
    }
    empezar(() => router.replace(`${ruta}?${p.toString()}`, { scroll: false }));
  }

  return (
    <>
      <div className={i.sel}>
        <span className={i.izq}>
          <IconoBento n="cal" s={16} />
        </span>
        <select
          aria-label="Periodo"
          value={periodo}
          onChange={(e) => {
            if (e.target.value === "personalizado") setAbierto(true);
            else {
              setAbierto(false);
              ir({ periodo: e.target.value, desde: null, hasta: null });
            }
          }}
        >
          {PERIODOS.filter((x) => x.id !== "personalizado").map((x) => (
            <option key={x.id} value={x.id}>
              {x.texto}
            </option>
          ))}
          <option value="personalizado">Elegir fechas</option>
        </select>
        <span className={i.der}>
          <IconoBento n="abajo" s={16} />
        </span>
      </div>
      {abierto && (
        <form
          className={i.fechas}
          onSubmit={(e) => {
            e.preventDefault();
            if (d && h) ir({ periodo: "personalizado", desde: d, hasta: h });
          }}
        >
          <label htmlFor="inf-desde">Desde</label>
          <input id="inf-desde" type="date" value={d} onChange={(e) => setD(e.target.value)} required />
          <label htmlFor="inf-hasta">Hasta</label>
          <input id="inf-hasta" type="date" value={h} onChange={(e) => setH(e.target.value)} required />
          <button type="submit" className={i.pillNegra}>
            Ver ese periodo
          </button>
        </form>
      )}
    </>
  );
}

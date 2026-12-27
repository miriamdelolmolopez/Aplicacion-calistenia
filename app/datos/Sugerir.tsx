"use client";

import { useRef, useState, type Ref } from "react";

const limpio = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

// Un campo de texto con su lista debajo (la del navegador no sale bien en muchos móviles).
// Primero las que empiezan por lo escrito y después las que lo contienen.
export default function Sugerir({ opciones, entrada, onElegir, ...campo }: { opciones: () => string[]; entrada: Ref<HTMLInputElement>; onElegir: () => void } & React.InputHTMLAttributes<HTMLInputElement>) {
  const [lista, setLista] = useState<string[]>([]);
  const caja = useRef<HTMLSpanElement>(null);
  const buscar = (q: string) => {
    const t = limpio(q);
    const todas = [...new Set(opciones())];
    if (todas.some((o) => o === q)) return setLista([]);
    const empiezan = todas.filter((o) => limpio(o).startsWith(t));
    setLista([...empiezan, ...todas.filter((o) => !empiezan.includes(o) && limpio(o).includes(t))].slice(0, 60));
  };
  return (
    <span className="sugerir" ref={caja}>
      <input {...campo} ref={entrada} autoComplete="off"
        onFocus={(e) => buscar(e.target.value)}
        onChange={(e) => { buscar(e.target.value); onElegir(); }}
        onBlur={(e) => { if (!caja.current?.contains(e.relatedTarget as Node)) setLista([]); }} />
      {lista.length > 0 && (
        <span className="sel-lista" role="listbox">
          {lista.map((o) => (
            <button type="button" role="option" aria-selected={false} key={o} onPointerDown={(e) => e.preventDefault()}
              onClick={(e) => {
                const i = caja.current!.querySelector("input")!;
                i.value = o;
                setLista([]);
                // Para que el formulario se entere (se va guardando lo escrito).
                i.dispatchEvent(new Event("input", { bubbles: true }));
                onElegir();
                e.preventDefault();
              }}>{o}</button>
          ))}
        </span>
      )}
    </span>
  );
}

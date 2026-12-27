"use client";

import { useEffect, useRef, useState } from "react";

export const limpio = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

type Op = { valor: string; texto: string };

// Un solo formato para todos los desplegables: los elegidos salen como etiquetas dentro de la caja,
// se escribe para buscar y la lista marca con ✓ lo elegido. Con «estrella», el primero es el principal.
function Campo({ titulo, obligatorio, opciones, valor, onChange, multiple, max = 99, estrella, crear, name, placeholder = "Buscar" }: {
  titulo: string; obligatorio?: boolean; opciones: Op[]; valor: string[]; onChange: (v: string[]) => void; multiple: boolean; max?: number; estrella?: boolean; crear?: boolean;
  name?: string | ((i: number) => string); placeholder?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [q, setQ] = useState("");
  const caja = useRef<HTMLDivElement>(null);
  const entrada = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => { if (caja.current && !caja.current.contains(e.target as Node)) { setAbierto(false); setQ(""); } };
    // «pointerdown» en captura: al arrastrar tarjetas se anula el «mousedown» y la lista no se enteraba.
    document.addEventListener("pointerdown", fuera, true);
    return () => document.removeEventListener("pointerdown", fuera, true);
  }, [abierto]);
  const todas: Op[] = [...opciones, ...valor.filter((v) => !opciones.some((o) => o.valor === v)).map((v) => ({ valor: v, texto: v }))];
  const texto = (v: string) => todas.find((o) => o.valor === v)?.texto ?? v;
  const lista = todas.filter((o) => limpio(o.texto).includes(limpio(q)));
  const llena = multiple && valor.length >= max;
  const alternar = (v: string) => {
    if (!multiple) { onChange(valor[0] === v ? (obligatorio ? valor : []) : [v]); setAbierto(false); setQ(""); return; }
    if (valor.includes(v)) onChange(valor.filter((x) => x !== v));
    else if (!llena) onChange([...valor, v]);
    setQ("");
    entrada.current?.focus();
  };
  const nuevo = crear && q.trim() && !todas.some((o) => limpio(o.texto) === limpio(q));
  const poner = () => { const t = q.trim().slice(0, 40); if (t) alternar(t); };
  return (
    <div className="bloque sel-campo" ref={caja}>
      <span className="c">{titulo}{obligatorio && <b className="rojo"> *</b>}</span>
      {name && (multiple ? valor.map((v, i) => <input key={v} type="hidden" name={typeof name === "function" ? name(i) : name} value={v} />) : <input type="hidden" name={name as string} value={valor[0] ?? ""} />)}
      {obligatorio && <input tabIndex={-1} aria-hidden style={{ position: "absolute", opacity: 0, height: 0, width: 0, pointerEvents: "none" }} required value={valor[0] ?? ""} onChange={() => {}} />}
      <div className={"sel-caja" + (abierto ? " abierta" : "")} onClick={() => { setAbierto(true); entrada.current?.focus(); }}>
        {valor.map((v, i) => (
          <span key={v} className={"sel-chip" + (estrella && i === 0 ? " principal" : estrella ? " secundario" : "")}>
            {estrella && i === 0 ? "★ " : ""}{texto(v)}
            {(multiple || !obligatorio) && <button type="button" aria-label={`Quitar ${texto(v)}`} onClick={(e) => { e.stopPropagation(); onChange(valor.filter((x) => x !== v)); }}>×</button>}
          </span>
        ))}
        <input ref={entrada} value={q} onChange={(e) => { setQ(e.target.value); setAbierto(true); }} onFocus={() => setAbierto(true)} aria-label={`Buscar ${titulo}`}
          placeholder={valor.length ? "" : placeholder}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); if (nuevo) poner(); else if (q.trim() && lista[0]) alternar(lista[0].valor); }
            else if (e.key === "Backspace" && !q && valor.length && multiple) onChange(valor.slice(0, -1));
            else if (e.key === "Escape") { setAbierto(false); setQ(""); }
          }} />
        <span className="sel-lupa" aria-hidden>{abierto ? "⌕" : "▾"}</span>
      </div>
      {abierto && (
        <div className="sel-lista" role="listbox">
          {!multiple && !obligatorio && <button type="button" className="gris" onClick={() => { onChange([]); setAbierto(false); setQ(""); }}>Ninguno</button>}
          {nuevo && <button type="button" className="crear" onClick={poner}>+ Crear «{q.trim()}»</button>}
          {lista.map((o) => {
            const on = valor.includes(o.valor);
            return <button type="button" key={o.valor} role="option" aria-selected={on} className={on ? "on" : ""} disabled={!on && llena} onClick={() => alternar(o.valor)}>{o.texto}{on && <span aria-hidden>✓</span>}</button>;
          })}
          {!lista.length && !nuevo && <small className="vacio">No hay resultados</small>}
        </div>
      )}
    </div>
  );
}

// Etiquetas o materiales: se eligen varios y se puede crear el que falte.
export function EtiquetasLibres({ valor, onChange, todas, titulo = "Etiquetas", campo }: { valor: string[]; onChange?: (v: string[]) => void; todas: string[]; titulo?: string; campo?: string }) {
  const [interno, setInterno] = useState(valor);
  const puestas = onChange ? valor : interno;
  return <Campo titulo={titulo} multiple crear name={campo} valor={puestas} onChange={onChange ?? setInterno} opciones={todas.map((x) => ({ valor: x, texto: x }))} placeholder="Buscar o crear" />;
}

// Una opción de una lista (tipo, dificultad…). Con permiteCrear, también se puede escribir una nueva.
export function Elegir({ titulo, valor, opciones, onChange, name, vacio = "Buscar", permiteCrear = false, obligatorio = false }: {
  titulo: string; valor: string; opciones: Op[]; onChange?: (v: string) => void; name?: string; vacio?: string; permiteCrear?: boolean; obligatorio?: boolean;
}) {
  const [interno, setInterno] = useState(valor);
  const actual = onChange ? valor : interno;
  return <Campo titulo={titulo} obligatorio={obligatorio} crear={permiteCrear} name={name} multiple={false} valor={actual ? [actual] : []} opciones={opciones}
    onChange={(v) => (onChange ? onChange(v[0] ?? "") : setInterno(v[0] ?? ""))} placeholder={vacio} />;
}

// Varias opciones de una lista con tope (p. ej. los músculos); con «estrella» el primero es el principal.
export function ElegirVarios({ titulo, valor, opciones, onChange, name, max, estrella, obligatorio, placeholder }: {
  titulo: string; valor: string[]; opciones: Op[]; onChange: (v: string[]) => void; name?: string | ((i: number) => string); max?: number; estrella?: boolean; obligatorio?: boolean; placeholder?: string;
}) {
  return <Campo titulo={titulo} multiple max={max} estrella={estrella} obligatorio={obligatorio} name={name} valor={valor} opciones={opciones} onChange={onChange} placeholder={placeholder} />;
}

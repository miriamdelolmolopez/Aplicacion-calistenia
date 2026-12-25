"use client";

export default function Imprimir({ texto }: { texto: string }) {
  return <button type="button" className="b s ancho no-imprimir" onClick={() => window.print()}>{texto}</button>;
}

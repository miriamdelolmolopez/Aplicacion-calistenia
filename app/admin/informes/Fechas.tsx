"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { RANGOS } from "./rangos";
import { SERVICIOS } from "./servicios";

// Filtro de fechas: el mismo en todas las pestañas de Informes.
export default function Fechas({ r, d, h, t, s }: { r: string; d: string; h: string; t: string; s: string }) {
  const router = useRouter();
  const [custom, setCustom] = useState(r === "custom");
  const [d1, setD1] = useState(d);
  const [h1, setH1] = useState(h);
  const ir = (rr: string, dd = "", hh = "", ss = s) => router.push(`/admin/informes?t=${t}&r=${rr}${dd && hh ? `&d=${dd}&h=${hh}` : ""}${ss ? `&s=${ss}` : ""}`);
  return (
    <div className="inf-fechas">
      <label className="inf-sel">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
        <select value={custom ? "custom" : r} aria-label="Fechas" onChange={(e) => { if (e.target.value === "custom") setCustom(true); else { setCustom(false); ir(e.target.value); } }}>
          {RANGOS.map(([v, x]) => <option key={v} value={v}>{x}</option>)}
        </select>
        <span aria-hidden>▾</span>
      </label>
      <label className="inf-sel">
        <select value={s} aria-label="Servicio" onChange={(e) => ir(r, r === "custom" ? d : "", r === "custom" ? h : "", e.target.value)}>
          <option value="">Todos los servicios</option>
          {SERVICIOS.map(([v, x]) => <option key={v} value={v}>{x}</option>)}
        </select>
        <span aria-hidden>▾</span>
      </label>
      {custom && (
        <span className="inf-custom">
          <input type="date" value={d1} onChange={(e) => setD1(e.target.value)} aria-label="Desde" />
          <input type="date" value={h1} onChange={(e) => setH1(e.target.value)} aria-label="Hasta" />
          <button type="button" className="b s" disabled={!d1 || !h1 || h1 < d1} onClick={() => ir("custom", d1, h1)}>Aplicar</button>
        </span>
      )}
    </div>
  );
}

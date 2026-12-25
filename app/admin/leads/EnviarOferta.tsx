"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import styles from "../admin.module.css";
import estilos from "./leads.module.css";
import Ventana from "./Ventana";
import { cadaTexto, cobroDe, PERIODOS } from "@/lib/periodos";
import { enviarOferta, type ResultadoOferta } from "./accionesOferta";
import type { TarifaLead } from "./tipos";

const enEuros = (c: number) => (c / 100).toFixed(2).replace(".00", "").replace(".", ",");
const euros = (c: number) => `${enEuros(c)} €`;

// «Enviar oferta»: a quién, qué tarifa y en cuántos pagos.
export default function EnviarOferta({ leads, inicial, tarifas, cerrar }: { leads: { id: string; nombre: string }[]; inicial: string; tarifas: TarifaLead[]; cerrar: () => void }) {
  const router = useRouter();
  const [lead, setLead] = useState(inicial);
  const [tipo, setTipo] = useState("");
  const [cuotas, setCuotas] = useState(1);
  const [escrito, setEscrito] = useState("1");
  const [matricula, setMatricula] = useState("");
  const [concepto, setConcepto] = useState("Matrícula");
  const [prueba, setPrueba] = useState("");
  const [cobro, setCobro] = useState("mes-1");
  const [otroCada, setOtroCada] = useState("2");
  const [otroPeriodo, setOtroPeriodo] = useState("meses");
  const [meses, setMeses] = useState("");
  const [importe, setImporte] = useState("");
  const [resultado, setResultado] = useState<ResultadoOferta>({});
  const [copiado, setCopiado] = useState(false);
  const [enviando, empezar] = useTransition();
  const precio = tarifas.find((t) => t.id === tipo)?.precio_centimos ?? 0;
  const repartir = (id: string, n: number) => {
    const p = tarifas.find((t) => t.id === id)?.precio_centimos ?? 0;
    setImporte(p ? enEuros(Math.round(p / Math.max(1, n))) : "");
  };
  // Al elegir la tarifa se rellena todo como está programada; luego se puede cambiar solo para esta persona.
  const elegir = (id: string) => {
    const t = tarifas.find((x) => x.id === id);
    const c = cobroDe(t?.facturacion);
    const pagos = c === "unico" ? (t?.num_pagos ?? 1) : 1;
    const n = c === "unico" ? pagos : 0;
    setTipo(id);
    setCuotas(n);
    setEscrito(String(pagos));
    setCobro(n === 0 ? c : "mes-1");
    setOtroCada(String(t?.facturacion_cada ?? 2));
    setOtroPeriodo(t?.facturacion_periodo ?? "meses");
    setMeses(t?.renovacion_meses ? String(t.renovacion_meses) : "");
    repartir(id, n);
    setMatricula(t?.cargo_inicial_centimos ? enEuros(t.cargo_inicial_centimos) : "");
    setConcepto(t?.cargo_inicial_concepto || "Matrícula");
    setPrueba(t?.prueba_dias ? String(t.prueba_dias) : "");
  };
  const fijo = PERIODOS.find((p) => p.v === cobro);
  const cadaN = fijo?.cada ?? (Number(otroCada) || 1);
  const periodo = fijo?.periodo ?? otroPeriodo;
  const cada = Math.round(Number(importe.replace(",", ".")) * 100) || 0;

  return (
    <Ventana titulo="Enviar oferta" cerrar={cerrar}>
      <form onSubmit={(e) => { e.preventDefault(); setCopiado(false); empezar(async () => { const r = await enviarOferta(lead, tipo, cuotas, importe, { matricula, concepto, prueba, cada: cadaN, periodo, meses }); setResultado(r); if (!r.error) router.refresh(); }); }}>
        {leads.length > 1 || !inicial ? (
          <label className="c">Para quién<select required value={lead} onChange={(e) => setLead(e.target.value)}><option value="">Elige un lead…</option>{leads.map((l) => <option key={l.id} value={l.id}>{l.nombre}</option>)}</select></label>
        ) : <p><b>{leads[0].nombre}</b></p>}
        <label className="c">Tarifa<select required value={tipo} onChange={(e) => elegir(e.target.value)}><option value="">Elige una tarifa…</option>{tarifas.filter((t) => t.precio_centimos > 0).map((t) => <option key={t.id} value={t.id}>{t.nombre} · {euros(t.precio_centimos)}</option>)}</select></label>
        <span className="c">Cómo paga</span>
        <span className="selector">
          {([[1, "Pago único o a plazos"], [0, "Suscripción"]] as const).map(([n, texto]) => (
            <button type="button" key={n} aria-pressed={n === 1 ? cuotas >= 1 : cuotas === 0} onClick={() => { setCuotas(n); setEscrito("1"); repartir(tipo, n); }}>{texto}</button>
          ))}
        </span>
        {cuotas === 0 && (
          <>
            <div className="dos">
              <label className="c">Cada cuánto<select value={cobro} onChange={(e) => setCobro(e.target.value)}>{PERIODOS.map((p) => <option key={p.v} value={p.v}>{p.t}</option>)}<option value="otro">Otro periodo…</option></select></label>
              <label className="c">Meses que dura<input type="number" min={1} max={120} value={meses} placeholder="Hasta que se cancele" onChange={(e) => setMeses(e.target.value)} /></label>
            </div>
            {cobro === "otro" && (
              <div className="dos">
                <label className="c">Se cobra cada<input type="number" required min={1} max={52} value={otroCada} onChange={(e) => setOtroCada(e.target.value)} /></label>
                <label className="c">&nbsp;<select aria-label="Semanas o meses" value={otroPeriodo} onChange={(e) => setOtroPeriodo(e.target.value)}><option value="semanas">semanas</option><option value="meses">meses</option></select></label>
              </div>
            )}
          </>
        )}
        <div className={cuotas >= 1 ? "dos" : ""}>
          {cuotas >= 1 && <label className="c">Número de pagos (uno al mes)<input type="number" required min={1} max={24} value={escrito} onChange={(e) => { setEscrito(e.target.value); const n = Number(e.target.value); if (Number.isInteger(n) && n >= 1 && n <= 24) { setCuotas(n); repartir(tipo, n); } }} onBlur={() => setEscrito(String(cuotas))} /></label>}
          <label className="c">{cuotas === 0 ? `Precio ${cadaTexto(cadaN, periodo)} (€)` : "Importe de cada pago (€)"}<input required inputMode="decimal" value={importe} onChange={(e) => setImporte(e.target.value)} /></label>
        </div>
        <div className="dos">
          <label className="c">{concepto} (€)<input inputMode="decimal" value={matricula} placeholder="0" onChange={(e) => setMatricula(e.target.value)} /></label>
          {cuotas !== 1 && <label className="c">Días de prueba gratis<input type="number" min={0} max={365} value={prueba} placeholder="0" onChange={(e) => setPrueba(e.target.value)} /></label>}
        </div>
        {cada > 0 && <p><small>{cuotas === 0 ? `${euros(cada)} ${cadaTexto(cadaN, periodo)}, ${meses ? `durante ${meses} meses` : "hasta que la canceles"}` : `Total: ${euros(cada * cuotas)}${precio && cada * cuotas !== precio ? ` (la tarifa cuesta ${euros(precio)})` : ""}`}</small></p>}
        {resultado.error && <p className={styles.error}>{resultado.error}</p>}
        {resultado.mensaje && (
          <>
            <p className={styles.aviso}>{resultado.mensaje}</p>
            <code className={estilos.enlace}>{resultado.enlace}</code>
            <p><button type="button" className="b s" onClick={() => navigator.clipboard.writeText(resultado.enlace ?? "").then(() => setCopiado(true)).catch(() => {})}>{copiado ? "Copiado" : "Copiar enlace"}</button></p>
          </>
        )}
        <button type="submit" className="b ancho negro" disabled={enviando || !!resultado.mensaje}>{enviando ? "Enviando…" : "Enviar oferta"}</button>
      </form>
    </Ventana>
  );
}

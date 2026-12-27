"use client";

import { useState } from "react";
import { mas } from "@/lib/dia";
import { PERIODOS } from "@/lib/periodos";

export type Tarifa = { id: string; nombre: string; precio: number; dias: number; fijo?: boolean; online?: boolean; facturacion?: string | null };
export type Hueco = { v: string; t: string };
const euros = (c: number) => String(c / 100).replace(".", ",");

export const Metodo = ({ v }: { v?: string }) => (
  <select name="metodo" defaultValue={v ?? "bizum"}>
    <option value="bizum">Bizum</option><option value="efectivo">Efectivo</option><option value="transferencia">Transferencia</option><option value="tarjeta">Tarjeta</option>
  </select>
);

// Servicio, fechas y pago. Las fechas se rellenan solas según lo que dura el servicio.
export type DescuentoOpcion = { id: string; nombre: string };

export function CamposTarifa({ tarifas, hoy, elegirEstado = true, descuentos = [], huecos = [], marcados = [] }: { tarifas: Tarifa[]; hoy: string; elegirEstado?: boolean; descuentos?: DescuentoOpcion[]; huecos?: Hueco[]; marcados?: string[] }) {
  const [id, setId] = useState(tarifas[0]?.id ?? "");
  const t = tarifas.find((x) => x.id === id);
  const [desde, setDesde] = useState(hoy);
  const [hasta, setHasta] = useState(mas(hoy, tarifas[0]?.dias ?? 30));
  const [pagado, setPagado] = useState(true);
  const suyo = (x?: Tarifa) => PERIODOS.find((p) => p.facturacion === x?.facturacion)?.v ?? "unico";
  const [cobro, setCobro] = useState(suyo(tarifas[0]));
  const [forma, setForma] = useState("bizum");
  const suscripcion = cobro !== "unico";
  // Por Bizum no hay cobros que se repitan, y Stripe solo cobra el online.
  const metodo = (forma === "stripe" && !t?.online) || (forma === "bizum" && suscripcion) ? (suscripcion ? "transferencia" : "bizum") : forma;
  const stripe = metodo === "stripe";
  return (
    <>
      <label className="c">Servicio
        <select name="tipo" required value={id} onChange={(e) => { setId(e.target.value); const n = tarifas.find((x) => x.id === e.target.value); if (n) { setHasta(mas(desde, n.dias)); setCobro(suyo(n)); } }}>
          {tarifas.map((x) => <option key={x.id} value={x.id}>{x.nombre} · {euros(x.precio)} €</option>)}
        </select>
      </label>
      {t?.fijo && (
        <fieldset className="opciones">
          <legend>Días fijos (solo podrá reservar estos)</legend>
          {huecos.map((h) => <label key={h.v}><input type="checkbox" name="fija" value={h.v} defaultChecked={marcados.includes(h.v)} /><span>{h.t}</span></label>)}
          {!huecos.length && <small>No hay ningún horario publicado para hoy. Publícalo en Reservas.</small>}
        </fieldset>
      )}
      <div className="dos">
        <label className="c">Cómo paga<select name="cobro" value={cobro} onChange={(e) => setCobro(e.target.value)}><option value="unico">Un solo pago</option>{PERIODOS.map((p) => <option key={p.v} value={p.v}>Suscripción: {p.t.toLowerCase()}</option>)}</select></label>
        <label className="c">Forma de pago<select name="metodo" value={metodo} onChange={(e) => setForma(e.target.value)}>
          {!suscripcion && <option value="bizum">Bizum</option>}<option value="efectivo">Efectivo</option><option value="transferencia">Transferencia</option><option value="tarjeta">Tarjeta</option>
          {t?.online && <option value="stripe">Stripe (enlace de pago)</option>}
        </select></label>
      </div>
      <label className="c">Importe (€)<input name="precio" key={id} defaultValue={t ? euros(t.precio) : ""} inputMode="decimal" /></label>
      {stripe ? (
        <p><small>Le enviamos un enlace para que ponga su tarjeta. La tarifa se activa cuando pague.</small></p>
      ) : (
        <>
          {suscripcion ? <p><small>Empieza hoy. Cada cobro lo marcas tú.</small></p> : (
            <div className="dos">
              <label className="c">Empieza<input type="date" name="desde" required value={desde} onChange={(e) => { setDesde(e.target.value); if (e.target.value && t) setHasta(mas(e.target.value, t.dias)); }} /></label>
              <label className="c">Termina<input type="date" name="hasta" required value={hasta} onChange={(e) => setHasta(e.target.value)} /></label>
            </div>
          )}
          {elegirEstado && (
            <label className="c">{suscripcion ? "Primer pago" : "Pago"}<select name="pagado" value={pagado ? "si" : "no"} onChange={(e) => setPagado(e.target.value === "si")}><option value="si">Ya está pagado</option><option value="no">Pendiente de pago</option></select></label>
          )}
          {!suscripcion && descuentos.length > 0 && <label className="c">Descuento (opcional)<select name="descuento" defaultValue=""><option value="">Sin descuento</option>{descuentos.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}</select></label>}
          {pagado && <label className="c">Día del pago<input type="date" name="pagado_en" required defaultValue={hoy} /></label>}
        </>
      )}
    </>
  );
}

// Lo que se le regala a una persona invitada.
export function CamposInvitado({ hoy }: { hoy: string }) {
  const [que, setQue] = useState("online");
  return (
    <>
      <label className="c">Qué puede probar<select name="que" value={que} onChange={(e) => setQue(e.target.value)}><option value="online">Online</option><option value="reservas">Reservas</option><option value="ambos">Las dos cosas</option></select></label>
      {que !== "online" && (
        <div className="dos">
          <label className="c">Créditos<input type="number" name="creditos" min={1} max={100} defaultValue={1} required /></label>
          <label className="c">De qué<select name="servicio"><option value="grupal">Clases en grupo</option><option value="individual">1 a 1</option></select></label>
        </div>
      )}
      <div className="dos">
        <label className="c">Desde<input type="date" name="desde" required defaultValue={hoy} /></label>
        <label className="c">Hasta<input type="date" name="hasta" required defaultValue={mas(hoy, 30)} /></label>
      </div>
      <small>«Hasta» es el último día en que puede usarlo: tiene que llegar, como mínimo, al día de la clase que vaya a probar.</small>
    </>
  );
}

"use client";

import { useState } from "react";
import { mas } from "@/lib/dia";

export type Tarifa = { id: string; nombre: string; precio: number; dias: number; fijo?: boolean };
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
  return (
    <>
      <label className="c">Servicio
        <select name="tipo" required value={id} onChange={(e) => { setId(e.target.value); const n = tarifas.find((x) => x.id === e.target.value); if (n) setHasta(mas(desde, n.dias)); }}>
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
        <label className="c">Empieza<input type="date" name="desde" required value={desde} onChange={(e) => { setDesde(e.target.value); if (e.target.value && t) setHasta(mas(e.target.value, t.dias)); }} /></label>
        <label className="c">Termina<input type="date" name="hasta" required value={hasta} onChange={(e) => setHasta(e.target.value)} /></label>
      </div>
      {elegirEstado && (
        <label className="c">Pago<select name="pagado" value={pagado ? "si" : "no"} onChange={(e) => setPagado(e.target.value === "si")}><option value="si">Ya está pagado</option><option value="no">Pendiente de pago</option></select></label>
      )}
      <div className="dos">
        <label className="c">Importe (€)<input name="precio" key={id} defaultValue={t ? euros(t.precio) : ""} inputMode="decimal" /></label>
        {pagado && <label className="c">Forma de pago<Metodo /></label>}
      </div>
      {descuentos.length > 0 && <label className="c">Descuento (opcional)<select name="descuento" defaultValue=""><option value="">Sin descuento</option>{descuentos.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}</select></label>}
      {pagado && <label className="c">Día del pago<input type="date" name="pagado_en" required defaultValue={hoy} /></label>}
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
    </>
  );
}

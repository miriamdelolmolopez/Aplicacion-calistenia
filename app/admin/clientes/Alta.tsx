"use client";

import { useState } from "react";
import Link from "next/link";
import { Boton } from "../../Cliente";
import { alta } from "./acciones";
import { CamposInvitado, CamposTarifa, type DescuentoOpcion, type Hueco, type Tarifa } from "./Campos";

export default function Alta({ tarifas, hoy, descuentos = [], ubicaciones = [], huecos = [], lead }: { lead?: { id: string; email: string; nombre: string }; huecos?: Hueco[]; tarifas: Tarifa[]; hoy: string; descuentos?: DescuentoOpcion[]; ubicaciones?: DescuentoOpcion[] }) {
  const [tipo, setTipo] = useState("alumno");
  return (
    <form action={alta} className="tarj">
      {lead && <><p><b>{lead.nombre}</b></p><input type="hidden" name="lead_id" value={lead.id} /></>}
      <label className="c">Correo<input type="email" name="correo" required maxLength={120} defaultValue={lead?.email} /></label>
      <label className="c">Es<select name="clase" value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="alumno">Alumno/a (cliente actual)</option><option value="invitado">Invitado/a</option></select></label>
      <label className="c">Ubicación (opcional)<select name="ubicacion_id" defaultValue=""><option value="">Sin ubicación</option>{ubicaciones.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}</select></label>
      {!ubicaciones.length && <p><small><Link href="/admin/equipo/ubicaciones/nueva">Crear la primera ubicación</Link></small></p>}
      {tipo === "alumno" ? <CamposTarifa key="a" tarifas={tarifas} hoy={hoy} descuentos={descuentos} huecos={huecos} /> : <CamposInvitado key="i" hoy={hoy} />}
      <p><small>Le llegará un correo para entrar y rellenar sus datos.</small></p>
      <Boton clase="b ancho">Dar de alta</Boton>
    </form>
  );
}

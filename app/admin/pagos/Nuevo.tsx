"use client";

import { useState } from "react";
import { Boton } from "../../Cliente";
import { nuevoPago } from "../clientes/acciones";
import { CamposTarifa, type DescuentoOpcion, type Hueco, type Tarifa } from "../clientes/Campos";

// «+ Añadir pago» desde la pantalla de Pagos: primero a quién, y luego lo mismo que en su ficha.
export default function NuevoPago({ personas, tarifas, hoy, descuentos, huecos }: { huecos: Hueco[]; personas: { id: string; nombre: string }[]; tarifas: Tarifa[]; hoy: string; descuentos: DescuentoOpcion[] }) {
  const [persona, setPersona] = useState("");
  return (
    <details className="capsula">
      <summary>+ Añadir pago</summary>
      <form action={nuevoPago} className="tarj">
        <label className="c">Cliente<select name="persona" required value={persona} onChange={(e) => setPersona(e.target.value)}><option value="">Elige una persona…</option>{personas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
        <CamposTarifa tarifas={tarifas} hoy={hoy} descuentos={descuentos} huecos={huecos} />
        <Boton clase="b ancho">Guardar</Boton>
      </form>
    </details>
  );
}

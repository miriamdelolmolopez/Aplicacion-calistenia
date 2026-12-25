"use client";

import { useRef } from "react";
import { Boton } from "../../Cliente";
import { cobrar } from "../clientes/acciones";
import { Metodo } from "../clientes/Campos";

// Botón «Marcar pagado»: al pulsarlo se abre una ventana con la forma de pago, el día, la hora y el importe.
export default function Cobrar({ persona, id, importe, hoy, ahora, desde }: { persona: string; id: string; importe: number; hoy: string; ahora: string; desde?: "pagos" }) {
  const ventana = useRef<HTMLDialogElement>(null);
  return (
    <>
      <span className="arriba"><button type="button" className="b s igual" onClick={() => ventana.current?.showModal()}>Marcar pagado</button></span>
      <dialog ref={ventana} className="ventana" onClick={(e) => { if (e.target === e.currentTarget) ventana.current?.close(); }}>
        <div className="flechas"><h2>Marcar como pagado</h2><button type="button" className="b s" onClick={() => ventana.current?.close()}>Cerrar</button></div>
        <form action={cobrar}>
          <input type="hidden" name="persona" value={persona} />
          <input type="hidden" name="id" value={id} />
          {desde && <input type="hidden" name="desde" value={desde} />}
          <label className="c">Forma de pago<Metodo /></label>
          <div className="dos">
            <label className="c">Día del pago<input type="date" name="fecha" required max={hoy} defaultValue={hoy} /></label>
            <label className="c">Hora<input type="time" name="hora" required defaultValue={ahora} /></label>
          </div>
          <label className="c">Importe (€)<input name="importe" required inputMode="decimal" defaultValue={String(importe / 100).replace(".", ",")} /></label>
          <Boton clase="b ancho">Guardar</Boton>
        </form>
      </dialog>
    </>
  );
}

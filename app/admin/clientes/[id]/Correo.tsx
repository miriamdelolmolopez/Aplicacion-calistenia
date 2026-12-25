"use client";

import { useRef, useState } from "react";
import { cambiarCorreo } from "../acciones";

// El correo se ve en su caja, pero no se puede escribir hasta pulsar «Cambiar».
export default function Correo({ persona, correo }: { persona: string; correo: string }) {
  const [editando, setEditando] = useState(false);
  const caja = useRef<HTMLInputElement>(null);
  return (
    <form action={cambiarCorreo} className="correo" key={correo}
      onSubmit={(e) => { if (!confirm("A partir de ahora entrará en CalisCoach con este correo. ¿Cambiarlo?")) e.preventDefault(); }}>
      <input type="hidden" name="persona" value={persona} />
      <label className="c">Correo<input ref={caja} type="email" name="correo" required maxLength={120} defaultValue={correo} readOnly={!editando} /></label>
      {editando ? (
        <>
          <button key="g" className="b">Guardar</button>
          <button key="c" type="button" className="b x" onClick={() => { if (caja.current) caja.current.value = correo; setEditando(false); }}>Cancelar</button>
        </>
      ) : (
        <button key="e" type="button" className="b s" onClick={() => { setEditando(true); caja.current?.focus(); }}>Cambiar</button>
      )}
    </form>
  );
}

"use client";

import { useActionState } from "react";
import { enlaceAcceso } from "../acciones";

export default function Acceso({ persona }: { persona: string }) {
  const [enlace, crear, pendiente] = useActionState(enlaceAcceso, "");
  return (
    <form action={crear}>
      <input type="hidden" name="persona" value={persona} />
      <button className="b s" disabled={pendiente}>Crear enlace de acceso</button>
      {enlace && <><input className="in" readOnly value={enlace} onFocus={(e) => e.target.select()} aria-label="Enlace de acceso" /><p><small>Cópialo y envíaselo. Sirve una sola vez.</small></p></>}
    </form>
  );
}

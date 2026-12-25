"use client";

import { useState } from "react";

export default function Copiar({ enlace }: { enlace: string }) {
  const [hecho, setHecho] = useState(false);
  return (
    <div className="correo">
      <label className="c">Enlace<input readOnly value={enlace} onFocus={(e) => e.target.select()} /></label>
      <button type="button" className="b" onClick={() => navigator.clipboard.writeText(enlace).then(() => setHecho(true))}>{hecho ? "Copiado" : "Copiar"}</button>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cerrarSesion } from "./perfil/salir";
import TamanoLetra from "./TamanoLetra";

// Foto de perfil flotante arriba a la derecha: modo claro u oscuro, editar perfil y cerrar sesión.
export default function MenuPerfil({ foto, inicial, editar, oscuro, borrados = 0 }: { foto: string | null; inicial: string; editar: string; oscuro: boolean; borrados?: number }) {
  const [abierto, setAbierto] = useState(false);
  const [modoOscuro, setModoOscuro] = useState(oscuro);
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => { if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false); };
    document.addEventListener("mousedown", fuera);
    return () => document.removeEventListener("mousedown", fuera);
  }, [abierto]);
  function cambiar() {
    const nuevo = !modoOscuro;
    setModoOscuro(nuevo);
    document.documentElement.dataset.tema = nuevo ? "oscuro" : "claro";
    document.cookie = `tema=${nuevo ? "oscuro" : "claro"};path=/;max-age=31536000;samesite=lax`;
  }
  return (
    <div className="mperfil" ref={caja}>
      <button type="button" className="mperfil-foto" aria-label="Mi perfil" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {foto ? <img src={foto} alt="" /> : inicial}
      </button>
      {borrados > 0 && <i className="cuenta-foto">{borrados}</i>}
      {abierto && (
        <div className="mperfil-menu" role="menu">
          <button type="button" role="menuitem" onClick={cambiar}>{modoOscuro ? "☀ Modo claro" : "☾ Modo oscuro"}</button>
          <TamanoLetra />
          {borrados > 0 && <Link href="/admin/ajustes/borrados" role="menuitem" onClick={() => setAbierto(false)}>Borrar cuentas <i className="cuenta-lead">{borrados}</i></Link>}
          <Link href={editar} role="menuitem" onClick={() => setAbierto(false)}>Editar perfil</Link>
          <form action={cerrarSesion}><button role="menuitem">Cerrar sesión</button></form>
        </div>
      )}
    </div>
  );
}

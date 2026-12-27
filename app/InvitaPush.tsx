"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { suscribirPush } from "./perfil/avisos/Push";

// Invita a activar las notificaciones con un toque (el móvil siempre pide permiso a cada persona).
export default function InvitaPush({ en, persona }: { en: boolean; persona: string }) {
  // Por persona: si en este móvil ya se entró con otra cuenta, a la nueva también se le ofrece.
  const clave = `push_luego:${persona}`;
  const ruta = usePathname();
  const [ver, setVer] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return;
    Promise.resolve().then(() => setVer(Notification.permission === "default" && !(Date.now() - Number(localStorage.getItem(clave) ?? 0) < 3 * 864e5)));
  }, [clave]);
  if (!ver || (ruta !== "/inicio" && ruta !== "/admin/inicio")) return null;
  const activar = async () => {
    try {
      await suscribirPush();
      setVer(false);
    } catch {
      if (Notification.permission === "denied") setVer(false);
      else setError(true);
    }
  };
  return (
    <div className="invita">
      <b>{en ? "Get notifications on this device" : "Recibe los avisos en este móvil"}</b>
      {error && <small role="alert">{en ? "Could not turn them on. Try again." : "No se han podido activar. Inténtalo de nuevo."}</small>}
      <div>
        <button type="button" className="b s" onClick={activar}>{en ? "Turn on" : "Activar"}</button>
        <button type="button" className="b x" onClick={() => { localStorage.setItem(clave, String(Date.now())); setVer(false); }}>{en ? "Not now" : "Ahora no"}</button>
      </div>
    </div>
  );
}

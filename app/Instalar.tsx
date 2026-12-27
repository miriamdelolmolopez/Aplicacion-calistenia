"use client";

import { useEffect, useState } from "react";

// Cómo añadir CalisCoach a la pantalla de inicio. Sale solo en el móvil, mientras no esté añadida:
// «Más tarde» la vuelve a enseñar a los 3 días y «Ya lo he hecho» a los 30 si se sigue entrando desde el navegador.
// Abierta desde el icono, no sale más.
const ESPERA = 3 * 864e5;

export function Pasos({ en, inicial }: { en: boolean; inicial: "iphone" | "android" }) {
  const [movil, setMovil] = useState(inicial);
  const t = (es: string, ing: string) => (en ? ing : es);
  return (
    <>
      <p>{t("CalisCoach no es una app de las que se descargan en el App Store o en Google Play: es una aplicación web. Puedes añadirla a tu pantalla de inicio y se verá como una app normal.", "CalisCoach is not an app you download from the App Store or Google Play: it is a web app. You can add it to your home screen and it will look like a normal app.")}</p>
      <div className="selector">
        {(["iphone", "android"] as const).map((m) => <button type="button" key={m} aria-current={movil === m ? "true" : undefined} onClick={() => setMovil(m)}>{m === "iphone" ? "iPhone" : "Android"}</button>)}
      </div>
      <ol className="pasos">
        {movil === "iphone" ? (
          <>
            <li>{t("Abre CalisCoach en Safari.", "Open CalisCoach in Safari.")}</li>
            <li>{t("Toca el botón Compartir (el cuadrado con una flecha hacia arriba).", "Tap the Share button (the square with an arrow pointing up).")}</li>
            <li>{t("Baja y toca «Añadir a pantalla de inicio».", "Scroll down and tap “Add to Home Screen”.")}</li>
            <li>{t("Toca «Añadir».", "Tap “Add”.")}</li>
          </>
        ) : (
          <>
            <li>{t("Abre CalisCoach en Chrome.", "Open CalisCoach in Chrome.")}</li>
            <li>{t("Toca los tres puntos de arriba a la derecha.", "Tap the three dots at the top right.")}</li>
            <li>{t("Toca «Añadir a pantalla de inicio» o «Instalar aplicación».", "Tap “Add to Home screen” or “Install app”.")}</li>
            <li>{t("Confirma con «Instalar» o «Añadir».", "Confirm with “Install” or “Add”.")}</li>
          </>
        )}
      </ol>
    </>
  );
}

export default function Instalar({ en, persona }: { en: boolean; persona: string }) {
  const CLAVE = `instalar:${persona}`;
  const [movil, setMovil] = useState<"iphone" | "android" | null>(null);

  useEffect(() => {
    try {
      const instalada = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
      if (instalada) return localStorage.setItem(CLAVE, "instalada");
      const g = localStorage.getItem(CLAVE);
      if (g === "instalada" || (g && Date.now() - Number(g) < ESPERA)) return;
      const ua = navigator.userAgent;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (/iPhone|iPad|iPod/.test(ua)) setMovil("iphone");
      else if (/Android/.test(ua)) setMovil("android");
    } catch {}
  }, [CLAVE]);

  if (!movil) return null;
  const cerrar = (valor: string) => {
    try {
      localStorage.setItem(CLAVE, valor);
    } catch {}
    setMovil(null);
  };
  return (
    <div className="instalar" role="dialog" aria-modal="true">
      <div>
        <h2>{en ? "Add CalisCoach to your home screen" : "Añade CalisCoach a tu pantalla de inicio"}</h2>
        <Pasos en={en} inicial={movil} />
        <p>{en ? "Then open it from that icon: it is also how you can get notifications." : "Después ábrela desde ese icono: así además podrás recibir los avisos en el móvil."}</p>
        <button type="button" className="b ancho" onClick={() => cerrar(String(Date.now() + 27 * 864e5))}>{en ? "I have done it" : "Ya lo he hecho"}</button>
        <button type="button" className="b x ancho" onClick={() => cerrar(String(Date.now()))}>{en ? "Later" : "Más tarde"}</button>
      </div>
    </div>
  );
}

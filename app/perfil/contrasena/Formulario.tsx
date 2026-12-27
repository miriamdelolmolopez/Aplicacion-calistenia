"use client";

import { useActionState } from "react";
import { cambiarContrasena, noLaRecuerdo, type Resultado } from "./acciones";

export default function Formulario({ en }: { en: boolean }) {
  const t = (es: string, ing: string) => (en ? ing : es);
  const [r, cambiar, cambiando] = useActionState(cambiarContrasena, null as Resultado);
  const [correo, pedir, pidiendo] = useActionState(noLaRecuerdo, null as Resultado);
  const aviso = (x: Resultado) => x && <p role="status" style={{ color: x.ok ? "var(--az)" : "var(--mal)" }}>{x.texto}</p>;
  return (
    <>
      <form action={cambiar}>
        <label className="c">{t("Contraseña actual", "Current password")}<input type="password" name="actual" autoComplete="current-password" required /></label>
        <label className="c">{t("Contraseña nueva", "New password")}<input type="password" name="nueva" autoComplete="new-password" minLength={8} required /></label>
        <label className="c">{t("Repite la contraseña nueva", "Repeat the new password")}<input type="password" name="repetida" autoComplete="new-password" minLength={8} required /></label>
        {aviso(r)}
        <button className="b ancho" disabled={cambiando}>{t("Cambiar contraseña", "Change password")}</button>
      </form>
      <form action={pedir} className="centro" style={{ marginTop: 14 }}>
        <button className="atras" disabled={pidiendo}>{t("No recuerdo la contraseña", "I don't remember my password")}</button>
        {aviso(correo)}
      </form>
    </>
  );
}

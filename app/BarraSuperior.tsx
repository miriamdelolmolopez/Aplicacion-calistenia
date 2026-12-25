"use client";

import Link from "next/link";
import styles from "./formularios.module.css";
import { IDIOMAS, textos, type Idioma } from "./textos";
import { useIdioma } from "./useIdioma";

// Barra de las pantallas de entrada: volver a la izquierda e idioma a la derecha.
export default function BarraSuperior({ izquierda }: { izquierda?: { href: string; texto: "volver" | "entrar" } }) {
  const [idioma, cambiarIdioma] = useIdioma();
  const t = textos[idioma];
  return (
    <header className={styles.barra}>
      {izquierda ? <Link href={izquierda.href} className={styles.enlaceBarra}>{izquierda.texto === "volver" ? "← " + t.volver : t.entrar}</Link> : <span />}
      <label className={styles.idioma}>
        <span className={styles.oculto}>{t.idioma}</span>
        <select value={idioma} onChange={(e) => cambiarIdioma(e.target.value as Idioma)}>
          {IDIOMAS.map((i) => <option key={i.codigo} value={i.codigo}>{i.nombre}</option>)}
        </select>
      </label>
    </header>
  );
}

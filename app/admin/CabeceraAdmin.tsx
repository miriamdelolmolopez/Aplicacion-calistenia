import type { ReactNode } from "react";
import styles from "./admin.module.css";

// Cabecera de las pantallas de Leads: el título (y, si lo hay, el botón de la derecha).
export default function CabeceraAdmin({ children }: { children: ReactNode }) {
  return <header className={styles.barra}>{children}</header>;
}

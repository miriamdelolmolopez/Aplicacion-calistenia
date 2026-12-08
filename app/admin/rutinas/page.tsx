import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { fechaCorta } from "@/lib/fechas";
import styles from "../admin.module.css";
import ListaRutinas, { type FilaRutina } from "./ListaRutinas";
import CabeceraAdmin from "../CabeceraAdmin";

export const metadata = { title: "Rutinas · Administración" };

type Persona = { nombre: string | null; apellidos: string | null; email: string | null };
type Fila = {
  id: string;
  nombre: string;
  estado: string;
  user_id: string | null;
  actualizado_en: string;
  profiles: Persona | null;
  rutina_sesiones: { id: string; rutina_items: { id: string }[] }[];
};

// Rutinas: las sesiones por días que prepara Miriam. Las de cada cliente están en su ficha.
export default async function Rutinas() {
  const { supabase } = await requireAdmin("online");

  const { data } = await supabase
    .from("rutinas")
    .select("id, nombre, estado, user_id, actualizado_en, profiles(nombre, apellidos, email), rutina_sesiones(id, rutina_items(id))")
    .is("user_id", null) // las rutinas de cada cliente están en su ficha
    .order("actualizado_en", { ascending: false });
  const todas = (data ?? []) as unknown as Fila[];

  const filas: FilaRutina[] = todas.map((r) => {
    const ejercicios = r.rutina_sesiones.reduce((n, s) => n + s.rutina_items.length, 0);
    return {
      id: r.id,
      nombre: r.nombre,
      estado: r.estado,
      sesiones: r.rutina_sesiones.length,
      ejercicios,
      editada: fechaCorta(r.actualizado_en),
    };
  });

  return (
    <main className={styles.pagina}>
      <CabeceraAdmin>
        <h1>Rutinas</h1>
        <Link href="/inicio" className={styles.enlaceBarra}>
          ← Volver
        </Link>
      </CabeceraAdmin>

      <section className={styles.tarjeta}>
        <p className={styles.ayuda}>Tus rutinas: sesiones por días con sus ejercicios. Para dárselas a un cliente, crea una rutina desde su ficha (pestaña Entrenamiento) empezando desde una de estas.</p>
        <ListaRutinas
          rutinas={filas}
          rutinasBase={todas.map((r) => ({
            id: r.id,
            texto: r.nombre,
          }))}
        />
      </section>
    </main>
  );
}

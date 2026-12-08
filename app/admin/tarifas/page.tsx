import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import styles from "../admin.module.css";
import type { TipoBono } from "./FormularioTarifa";
import ListaTarifas from "./ListaTarifas";
import CabeceraAdmin from "../CabeceraAdmin";

export const metadata = { title: "Servicios · Administración" };

export default async function Tarifas() {
  const { supabase } = await requireAdmin("tarifas");

  const columnas = "id, nombre, nombre_en, servicio, clases, precio_centimos, validez_dias, orden, activo, requiere_pago, servicio2, clases2, iva_porcentaje, validez_dias2";
  const pedir = (cols: string) =>
    supabase
      .from("tipos_bono")
      .select(cols)
      .not("nombre", "like", "Prueba gratuita · %") // las pruebas de invitados son internas
      .order("orden")
      .order("servicio")
      .order("precio_centimos");
  // Si todavía no se ha ejecutado el SQL 099 («bono por tipo de clase»), se lee sin esa columna y no sale la opción.
  const completa = await pedir(columnas + ", tipos_clase_permitidos");
  const conClases = !completa.error;
  const { data } = conClases ? completa : await pedir(columnas);
  const { data: clasesGrupales } = conClases
    ? await supabase.from("tipos_clase").select("id, nombre").eq("servicio", "grupal").eq("activo", true).order("nombre")
    : { data: [] };

  return (
    <main className={styles.pagina}>
      <CabeceraAdmin>
        <h1>Servicios</h1>
        <Link href="/admin" className={styles.enlaceBarra}>
          ← Volver
        </Link>
      </CabeceraAdmin>

      <section className={styles.tarjeta}>
        <p className={styles.ayuda}>
          Aquí decides qué se vende, a qué precio, con qué IVA, cuántas clases (créditos) incluye y cuándo caduca. Cambiar una tarifa no afecta a
          lo que ya has vendido. Si no quieres vender una, desactívala en vez de eliminarla.
        </p>
        <ListaTarifas tarifas={(data ?? []) as unknown as TipoBono[]} clasesGrupales={(clasesGrupales ?? []) as { id: string; nombre: string }[]} conClases={conClases} />
      </section>
    </main>
  );
}

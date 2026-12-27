import { requireLeads } from "./acceso";
import styles from "../admin.module.css";
import CabeceraAdmin from "../CabeceraAdmin";
import { catalogosDe, estadosDe } from "./datos";
import ListaLeads from "./ListaLeads";
import { COLUMNAS_LEAD, type Lead, type TarifaLead } from "./tipos";

export const metadata = { title: "Leads · Administración" };

export default async function Leads() {
  const { supabase, duenoId } = await requireLeads();
  const [estados, { etiquetas, tipos, origenes }] = await Promise.all([estadosDe(duenoId), catalogosDe(duenoId)]);
  const { data: tarifas } = await supabase.from("tipos_bono").select("id, nombre, servicio, precio_centimos, facturacion, facturacion_cada, facturacion_periodo, num_pagos, renovacion_meses, prueba_dias, cargo_inicial_concepto, cargo_inicial_centimos").eq("activo", true).eq("servicio", "online").is("servicio2", null).gt("precio_centimos", 0).not("nombre", "like", "Prueba gratuita · %").order("orden").order("precio_centimos");
  // Solo salen los leads de este entrenador (además, la base de datos lo exige).
  const { data } = await supabase.from("leads").select(COLUMNAS_LEAD).eq("entrenador_id", duenoId).order("llegada_en", { ascending: false }).limit(2000);

  return (
    <div className={styles.pagina} style={{ maxWidth: "none" }}>
      <CabeceraAdmin>
        <h1>Leads</h1>
      </CabeceraAdmin>
      <ListaLeads leads={(data ?? []) as Lead[]} estados={estados} etiquetas={etiquetas} tipos={tipos} origenes={origenes} tarifas={(tarifas ?? []) as TarifaLead[]} />
    </div>
  );
}

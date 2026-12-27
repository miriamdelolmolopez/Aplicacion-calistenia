import { requireLeads } from "./acceso";
import styles from "../admin.module.css";
import CabeceraAdmin from "../CabeceraAdmin";
import { catalogosDe, estadosDe } from "./datos";
import ListaLeads from "./ListaLeads";
import { COLUMNAS_LEAD, colorDe, type Lead, type TarifaLead } from "./tipos";
import Paneles from "../Paneles";
import { Bloque, PorMes, PorTipo, ultimos12 } from "../Graficas";
import { clave, hoy } from "@/lib/dia";

export const metadata = { title: "Leads · Administración" };

export default async function Leads() {
  const { supabase, duenoId } = await requireLeads();
  const [estados, { etiquetas, tipos, origenes }] = await Promise.all([estadosDe(duenoId), catalogosDe(duenoId)]);
  const { data: tarifas } = await supabase.from("tipos_bono").select("id, nombre, servicio, precio_centimos, facturacion, facturacion_cada, facturacion_periodo, num_pagos, renovacion_meses, prueba_dias, cargo_inicial_concepto, cargo_inicial_centimos").eq("activo", true).eq("servicio", "online").is("servicio2", null).gt("precio_centimos", 0).not("nombre", "like", "Prueba gratuita · %").order("orden").order("precio_centimos");
  // Solo salen los leads de este entrenador (además, la base de datos lo exige).
  const { data } = await supabase.from("leads").select(COLUMNAS_LEAD).eq("entrenador_id", duenoId).order("llegada_en", { ascending: false }).limit(2000);

  const lista = (data ?? []) as Lead[];
  const dia = hoy();
  const meses = ultimos12(dia);
  const delMes = (m: string) => lista.filter((l) => clave(l.llegada_en).startsWith(m));
  const porMes = meses.map((m) => delMes(m).length);
  const convertidos = lista.filter((l) => l.cliente_id).length;
  const origenesN = new Map<string, number>();
  for (const l of lista) origenesN.set(l.destino || "Manual", (origenesN.get(l.destino || "Manual") ?? 0) + 1);
  const graficas = (
    <>
      <Bloque titulo="Leads por mes" nota={`Últimos 12 meses: ${porMes.reduce((a, b) => a + b, 0)} leads.`}><PorMes meses={meses} valores={porMes} /></Bloque>
      <Bloque titulo="Tasa de conversión" nota={`${convertidos} de ${lista.length} leads se han convertido en cliente. Por mes de llegada:`}>
        <b className="g-cifra">{lista.length ? Math.round((convertidos / lista.length) * 100) : 0} %</b>
        <PorMes meses={meses} valores={meses.map((m) => { const l = delMes(m); return l.length ? Math.round((l.filter((x) => x.cliente_id).length / l.length) * 100) : null; })} texto={(n) => `${n}%`} />
      </Bloque>
      <Bloque titulo="De dónde llegan"><PorTipo filas={[...origenesN].sort((a, b) => b[1] - a[1]).map(([texto, n]) => ({ texto, n }))} /></Bloque>
      <Bloque titulo="Leads por estado"><PorTipo filas={estados.map((e) => ({ texto: e.nombre, n: lista.filter((l) => l.estado_id === e.id).length, color: colorDe(e.color).fg }))} /></Bloque>
    </>
  );

  return (
    <div className={styles.pagina} style={{ maxWidth: "none" }}>
      <CabeceraAdmin>
        <h1>Leads</h1>
      </CabeceraAdmin>
      <ListaLeads antes={<Paneles fechas={lista.map((l) => clave(l.llegada_en))} hoy={dia} cosa={["lead", "leads"]} explica="Los días marcados son los que llegaron leads; el número pequeño dice cuántos." graficas={graficas} />} leads={lista} estados={estados} etiquetas={etiquetas} tipos={tipos} origenes={origenes} tarifas={(tarifas ?? []) as TarifaLead[]} />
    </div>
  );
}

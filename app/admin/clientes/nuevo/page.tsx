import { admin } from "@/lib/yo";
import { hoy } from "@/lib/dia";
import { Atras } from "../../../ui";
import Alta from "../Alta";
import { requireLeads } from "../../leads/acceso";
import { huecosFijos } from "@/lib/fijas";
import { descuentosActivos, tarifasActivas, ubicacionesActivas } from "../tarifas";

export default async function ClienteNuevo({ searchParams }: PageProps<"/admin/clientes/nuevo">) {
  await admin("Clientes", "editar");
  // «Convertir en cliente» desde un lead.
  const idLead = (await searchParams).lead;
  let lead: { id: string; email: string; nombre: string } | undefined;
  if (typeof idLead === "string" && /^[0-9a-f-]{36}$/.test(idLead)) {
    const { supabase, duenoId } = await requireLeads();
    const { data } = await supabase.from("leads").select("id, nombre, apellidos, email").eq("id", idLead).eq("entrenador_id", duenoId).maybeSingle();
    if (data) lead = { id: data.id, email: data.email, nombre: `${data.nombre} ${data.apellidos}`.trim() };
  }
  const [tarifas, ubicaciones, descuentos] = await Promise.all([tarifasActivas(), ubicacionesActivas(), descuentosActivos()]);
  return (
    <>
      <Atras href="/admin/clientes" t="Clientes" />
      <h1>{lead ? "Convertir en cliente" : "Cliente nuevo"}</h1>
      <Alta lead={lead} tarifas={tarifas} hoy={hoy()} descuentos={descuentos} ubicaciones={ubicaciones} huecos={await huecosFijos()} />
    </>
  );
}

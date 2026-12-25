import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { SERVICIOS_RESERVA } from "@/app/admin/informes/servicios";

export type TipoServicio = { clave: string; nombre: string; activo: boolean };

// Los tipos de servicio que ha creado la profesora; si la tabla aún no existe, los cuatro de siempre.
export async function tiposServicio(soloActivos = true): Promise<TipoServicio[]> {
  const { data, error } = await createAdminClient().from("tipos_servicio").select("clave, nombre, activo").order("orden").order("nombre");
  if (error || !data?.length) return SERVICIOS_RESERVA.map(([clave, nombre]) => ({ clave, nombre, activo: true }));
  const lista = data as TipoServicio[];
  return soloActivos ? lista.filter((t) => t.activo) : lista;
}

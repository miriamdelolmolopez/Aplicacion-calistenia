import "server-only";
import { randomInt } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

// Enlaces de prueba gratuita: cada uno tiene su código y la tarifa gratuita que entrega.
// Letras y números sin los que se confunden (0/O, 1/I).
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generarCodigo(largo = 8): string {
  let c = "";
  for (let i = 0; i < largo; i++) c += ALFABETO[randomInt(ALFABETO.length)];
  return c;
}

// ¿El código es de un enlace activado?
export async function codigoValido(codigo: string | undefined): Promise<boolean> {
  if (!codigo) return false;
  const { data } = await createAdminClient().from("enlaces_prueba").select("id").eq("codigo", codigo.trim().toUpperCase()).eq("activo", true).maybeSingle();
  return !!data;
}

import "server-only";
import { quien } from "@/lib/yo";
import { createAdminClient } from "@/lib/supabase/admin";

const persona = async (id: string) => {
  const { data } = await createAdminClient().from("profiles").select("nombre, apellidos, email").eq("id", id).maybeSingle();
  return [data?.nombre, data?.apellidos].filter(Boolean).join(" ") || (data?.email as string | undefined) || "";
};

// De quién es un bono, pago, reserva… (hay que preguntarlo antes si se va a borrar).
export async function duenoDe(tabla: "bonos" | "pagos" | "reservas" | "rutinas" | "lista_espera" | "plantilla_fijas", id: string) {
  const { data } = await createAdminClient().from(tabla).select("user_id").eq("id", id).maybeSingle();
  return (data?.user_id as string | null) ?? null;
}

export async function nombreDe(tabla: string, id: string, campo = "nombre", clave = "id") {
  const { data } = await createAdminClient().from(tabla).select(campo).eq(clave, id).maybeSingle();
  return String((data as unknown as Record<string, unknown> | null)?.[campo] ?? "");
}

// Apunta un cambio en el historial. Nunca hace fallar la acción que lo llama.
export async function anotar(accion: string, o: { persona?: string | null; cliente?: string; detalle?: string; si?: boolean } = {}) {
  if (o.si === false) return;
  try {
    const q = await quien();
    if (!q) return;
    const { error } = await createAdminClient().from("registro_cambios").insert({
      autor_id: q.id, autor: (await persona(q.id)) || "Sin nombre", accion,
      cliente_id: o.persona || null, cliente: o.cliente ?? (o.persona ? await persona(o.persona) : ""), detalle: (o.detalle ?? "").slice(0, 200),
    });
    if (error) console.error("historial", error.message);
  } catch (e) {
    console.error("historial", e);
  }
}

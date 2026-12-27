import { sinAgotadas } from "./sinAgotadas";
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { quien } from "@/lib/yo";

// Cada persona con su estado: al día, debe, sin bono o congelada.
export async function listaClientes() {
  const db = createAdminClient();
  // Una cuota que todavía no ha vencido no es deuda.
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());
  const q = await quien();
  const suyosSolo = q && !q.esAdmin && q.equipo?.soloSusClientes ? q.equipo.clientes : null;
  const [{ data: personas }, { data: bonos }, { data: pendientes }] = await Promise.all([
    db.from("profiles").select("id, nombre, apellidos, email, telefono, rol, congelado, creado_en").not("rol", "in", "(admin,coach,archivado)").order("nombre"),
    db.from("bonos").select("user_id, servicio, estado, clases_restantes, activo_desde, caduca_en, tipos_bono(nombre)").in("estado", ["activo", "en_cola", "agotado"]),
    db.from("pagos").select("user_id, importe_centimos, vence_en").eq("estado", "pendiente"),
  ]);
  type B = { user_id: string; servicio: string; estado: string; clases_restantes: number; activo_desde: string | null; caduca_en: string | null; tipos_bono: { nombre: string } | null };
  return (personas ?? []).filter((p) => !suyosSolo || suyosSolo.has(p.id)).map((p) => {
    const suyos = sinAgotadas(((bonos ?? []) as unknown as B[]).filter((b) => b.user_id === p.id));
    const deuda = (pendientes ?? []).filter((x) => x.user_id === p.id && (!x.vence_en || x.vence_en <= hoy)).reduce((a, x) => a + x.importe_centimos, 0);
    return {
      ...p,
      nombreCompleto: [p.nombre, p.apellidos].filter(Boolean).join(" ") || p.email || "Sin nombre",
      bonos: suyos,
      plan: suyos.map((b) => b.tipos_bono?.nombre).filter(Boolean).join(" + "),
      deuda,
    };
  });
}

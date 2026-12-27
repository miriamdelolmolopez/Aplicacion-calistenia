import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { avisarClaseCancelada } from "@/lib/avisos";
import { avanzar } from "@/lib/reglas-clase";

// Cada pocos minutos: apunta las plazas fijas, pasa el turno de las listas de espera y cancela las clases sin el mínimo.
export async function GET(request: Request) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || request.headers.get("authorization") !== `Bearer ${secreto}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const db = createAdminClient();
  const { data: esperas, error } = await db.from("lista_espera").select("sesion_id, sesiones_clase!inner(empieza_en)").gt("sesiones_clase.empieza_en", new Date().toISOString());
  if (error) return NextResponse.json({ error: "No se ha podido leer" }, { status: 500 });
  await db.rpc("reservar_fijas"); // por si alguien ha vuelto a tener créditos
  const sesiones = [...new Set((esperas ?? []).map((e) => e.sesion_id as string))];
  for (const s of sesiones) await avanzar(s);
  const { data: canceladas } = await db.rpc("cancelar_sin_minimo");
  for (const s of (canceladas ?? []) as string[]) await avisarClaseCancelada(s, 0, []);
  return NextResponse.json({ listas: sesiones.length, canceladas: canceladas?.length ?? 0 });
}

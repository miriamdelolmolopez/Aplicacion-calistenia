import { NextResponse } from "next/server";
import { avisarMinimos } from "@/lib/avisos";
import { descongelarVencidos } from "@/lib/congelados";
import { avisarDiaDeEntreno } from "@/lib/diasEntreno";
import { createAdminClient } from "@/lib/supabase/admin";
import { avisarAdminBonosPorCaducar, avisarAdminCumples, bonoAgotado, bonoPorCaducar, recordatorioClase, felicitarCumpleanos, mensajeTrasPrueba, recordatorioPrueba } from "@/lib/automatizaciones";
import { ejecutarReglas } from "@/lib/reglas";

// Una vez al día (ver vercel.json). Sin "Authorization: Bearer <CRON_SECRET>" no hace nada.
// Solo manda los avisos que se pueden ver y apagar en Notificaciones y en Automatizaciones.
export async function GET(request: Request) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || request.headers.get("authorization") !== `Bearer ${secreto}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const db = createAdminClient();
  await db.rpc("refrescar_bonos");
  await db.rpc("renovar_suscripciones"); // suscripciones mensuales que ya tocan
  await db.rpc("reservar_fijas"); // sin el paso 124 da error y no pasa nada
  const [descongelados, diaDeEntreno, minimos, porCaducar, agotados, recordatorios, caducanAdmin] = await Promise.all([
    descongelarVencidos().catch(() => 0),
    avisarDiaDeEntreno().catch(() => 0),
    avisarMinimos(),
    bonoPorCaducar(),
    bonoAgotado(),
    recordatorioClase(),
    avisarAdminBonosPorCaducar(),
  ]);
  // Las que se ven y se apagan en Automatizaciones.
  await Promise.all([felicitarCumpleanos(), recordatorioPrueba(), mensajeTrasPrueba()]).catch(() => null);
  await avisarAdminCumples();
  const propias = await ejecutarReglas().catch(() => 0);
  return NextResponse.json({ propias, descongelados, diaDeEntreno, minimos, porCaducar, agotados, recordatorios, caducanAdmin });
}

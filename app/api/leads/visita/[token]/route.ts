import { NextResponse } from "next/server";
import { huella } from "@/lib/leadsEntrada";
import { createAdminClient } from "@/lib/supabase/admin";

// Cuenta una visita a la web conectada. La web llama aquí al cargarse (ver «Cómo usarla» en Leads).
// Solo se suma 1 al contador del día: no se guarda IP ni nada de la persona.

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const ROBOTS = /bot|crawl|spider|slurp|preview|headless|lighthouse|monitor|curl|wget/i;

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!token || token.length > 100) return new NextResponse(null, { status: 404, headers: CORS });
  if (ROBOTS.test(request.headers.get("user-agent") ?? "")) return new NextResponse(null, { status: 204, headers: CORS });

  const admin = createAdminClient();
  const { data: conexion } = await admin.from("leads_conexiones").select("id, activo").eq("token_hash", huella(token)).maybeSingle();
  if (!conexion || !conexion.activo) return new NextResponse(null, { status: 404, headers: CORS });
  await admin.rpc("registrar_visita_lead", { p_conexion: conexion.id });
  return new NextResponse(null, { status: 204, headers: CORS });
}

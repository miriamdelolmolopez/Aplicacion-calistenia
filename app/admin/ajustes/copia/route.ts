import { admin } from "@/lib/yo";

const TABLAS = ["profiles", "bonos", "tipos_bono", "pagos", "movimientos_bono", "tipos_clase", "sesiones_clase", "reservas", "lista_espera", "plazas_fijas", "plantillas_horario", "plantilla_clases", "notas_cliente", "ejercicios", "ejercicio_musculos", "rutinas", "rutina_sesiones", "rutina_items", "entrenos", "entreno_series", "consentimientos", "textos_legales", "documentos_legales", "firmas_legales", "facturas", "ajustes"];

// Copia de seguridad: todo en un archivo. Solo administración.
export async function GET() {
  const { db } = await admin();
  const copia: Record<string, unknown[]> = {};
  for (const tabla of TABLAS) {
    const filas: unknown[] = [];
    for (let desde = 0; ; desde += 1000) {
      const { data, error } = await db.from(tabla).select("*").range(desde, desde + 999);
      if (error || !data) break;
      filas.push(...data);
      if (data.length < 1000) break;
    }
    copia[tabla] = filas;
  }
  return new Response(JSON.stringify(copia, null, 1), {
    headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="calis-copia-${new Date().toISOString().slice(0, 10)}.json"`, "Cache-Control": "no-store" },
  });
}

import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { notificarApp } from "@/lib/notificaciones";
import { enviarCorreo } from "@/lib/email";
import { correoSimple } from "@/lib/plantillas-email";

// Aviso a las administradoras en la campana (y el móvil) y por correo.
export async function avisarAdmin(a: { tipo: "admin_lead" | "admin_pago"; titulo: string; frase: string; ruta: string; ref: string }) {
  try {
    const { data } = await createAdminClient().from("profiles").select("id, email").eq("rol", "admin");
    await notificarApp((data ?? []).map((x) => x.id as string), { tipo: a.tipo, titulo: a.titulo, cuerpo: a.frase, enlace: a.ruta, ref: a.ref });
    for (const x of data ?? []) {
      if (x.email) await enviarCorreo(correoSimple({ para: x.email as string, idioma: "es", asunto: a.titulo, frase: a.frase, boton: { texto: "Abrir CalisCoach", ruta: a.ruta } }));
    }
  } catch (e) {
    console.error("[aviso admin]", e);
  }
}

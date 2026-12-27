import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { avisarPlazaLiberada, personas, protegido } from "@/lib/avisos";
import { notificarApp } from "@/lib/notificaciones";
import { enviarCorreo } from "@/lib/email";
import { correoSimple, fechaHora } from "@/lib/plantillas-email";
import { deClase } from "@/lib/config-reservas";

// Tras liberarse una plaza: con turnos se avisa a una sola persona; sin turnos, a toda la lista.
export async function plazaLibre(sesionId: string) {
  const db = createAdminClient();
  const { data: s } = await db.from("sesiones_clase").select("*, tipos_clase(*)").eq("id", sesionId).maybeSingle();
  const g = deClase(s, s?.tipos_clase);
  const turnos = g.espera_minutos || 0;
  const auto = g.espera_auto === 1;
  if (!turnos && !auto) return avisarPlazaLiberada(sesionId);
  await avanzar(sesionId);
}

export async function avanzar(sesionId: string) {
  const db = createAdminClient();
  const { data: persona, error } = await db.rpc("avanzar_espera", { p_sesion: sesionId });
  if (error || !persona) return;
  await protegido("turno de lista de espera", async () => {
    const [p] = await personas([persona as string]);
    const { data: s } = await db.from("sesiones_clase").select("*, tipos_clase(*)").eq("id", sesionId).single();
    const x = s as unknown as { empieza_en: string; tipos_clase: { nombre: string } };
    const g = deClase(s, x.tipos_clase);
    const c = { empieza_en: x.empieza_en, tipos_clase: { nombre: x.tipos_clase.nombre, espera_auto: g.espera_auto === 1, espera_minutos: g.espera_minutos } };
    const en = p.idioma === "en";
    const cuando = fechaHora(c.empieza_en, p.idioma);
    const titulo = c.tipos_clase.espera_auto ? (en ? "You are in" : "Ya tienes plaza") : en ? "A spot for you" : "Hay una plaza para ti";
    const cuerpo = c.tipos_clase.espera_auto
      ? en ? `We have booked you into ${c.tipos_clase.nombre}, ${cuando}.` : `Te hemos apuntado a ${c.tipos_clase.nombre}, ${cuando}.`
      : en ? `${c.tipos_clase.nombre}, ${cuando}. You have ${c.tipos_clase.espera_minutos} minutes to accept it in CalisCoach.` : `${c.tipos_clase.nombre}, ${cuando}. Tienes ${c.tipos_clase.espera_minutos} minutos para aceptarla en CalisCoach.`;
    await notificarApp(p.id, { tipo: "plaza_liberada", titulo, cuerpo, enlace: "/clases", ref: `${sesionId}:${p.id}:${new Date().toISOString().slice(0, 16)}` });
    if (p.email) await enviarCorreo(correoSimple({ para: p.email, idioma: en ? "en" : "es", asunto: titulo, frase: cuerpo, boton: { texto: en ? "Open CalisCoach" : "Abrir CalisCoach", ruta: "/clases" } }));
  });
}

"use server";

import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireLeads } from "./acceso";
import { createAdminClient } from "@/lib/supabase/admin";
import { enviarCorreo } from "@/lib/email";
import { correoSimple } from "@/lib/plantillas-email";
import { emailValido } from "@/lib/validaciones";
import { euro } from "@/lib/dia";
import { cadaTexto } from "@/lib/periodos";

const UUID = /^[0-9a-f-]{36}$/i;
export type ResultadoOferta = { error?: string; mensaje?: string; enlace?: string };

export async function enviarOferta(leadId: string, tipoId: string, cuotas: number, importe: string, extra: { matricula: string; concepto: string; prueba: string; cada: number; periodo: string; meses: string } = { matricula: "", concepto: "", prueba: "", cada: 1, periodo: "meses", meses: "" }): Promise<ResultadoOferta> {
  const { user, duenoId } = await requireLeads("editar");
  if (!UUID.test(leadId) || !UUID.test(tipoId)) return { error: "Elige a quién y qué tarifa." };
  const centimos = Math.round(Number(importe.replace(",", ".")) * 100);
  const renueva = cuotas === 0; // 0 = suscripción que se renueva sola
  if (!Number.isInteger(cuotas) || cuotas < 0 || cuotas > 24) return { error: "El número de pagos no es válido." };
  if (!Number.isFinite(centimos) || centimos < 50 || centimos > 1_000_000) return { error: "El importe no es válido (mínimo 0,50 €)." };

  const matricula = Math.round(Number(extra.matricula.replace(",", ".") || 0) * 100);
  if (!Number.isFinite(matricula) || matricula < 0 || (matricula > 0 && matricula < 50) || matricula > 1_000_000) return { error: "La matrícula no es válida (0 o al menos 0,50 €)." };
  // La prueba gratis solo existe cuando se paga cada mes o en varias veces.
  const prueba = cuotas === 1 ? 0 : Math.round(Number(extra.prueba || 0));
  if (!Number.isFinite(prueba) || prueba < 0 || prueba > 365) return { error: "Los días de prueba no son válidos." };
  const concepto = extra.concepto.trim().slice(0, 80) || "Matrícula";
  const periodo = extra.periodo === "semanas" ? "semanas" : "meses";
  const cada = renueva ? extra.cada : 1;
  if (!Number.isInteger(cada) || cada < 1 || cada > (periodo === "semanas" ? 52 : 12)) return { error: "Cada cuánto se cobra no es válido (hasta 12 meses o 52 semanas)." };
  const dura = renueva && extra.meses.trim() ? Number(extra.meses) : null;
  if (dura !== null && (!Number.isInteger(dura) || dura < 1 || dura > 120)) return { error: "Los meses que dura no son válidos." };
  const db = createAdminClient();
  const { data: lead } = await db.from("leads").select("nombre, email, idioma, cliente_id").eq("id", leadId).eq("entrenador_id", duenoId).maybeSingle();
  if (!lead) return { error: "No se ha encontrado el lead." };
  if (lead.cliente_id) return { error: "Este lead ya es cliente." };
  const correo = String(lead.email).toLowerCase();
  if (!emailValido(correo)) return { error: "Este lead no tiene un correo válido: añádelo en su ficha." };
  const { data: cuenta } = await db.from("profiles").select("rol").eq("email", correo).maybeSingle();
  if (cuenta && (cuenta.rol === "admin" || cuenta.rol === "coach")) return { error: "Ese correo es de alguien del equipo." };
  const { data: tarifa } = await db.from("tipos_bono").select("nombre").eq("id", tipoId).eq("activo", true).eq("servicio", "online").is("servicio2", null).maybeSingle();
  if (!tarifa) return { error: "Las ofertas son solo para entrenamiento online. A los presenciales, conviértelos en cliente." };

  // Solo vale la última oferta enviada.
  await db.from("ofertas").update({ estado: "anulada" }).eq("lead_id", leadId).eq("estado", "enviada");
  const token = randomBytes(24).toString("base64url");
  const { error } = await db.from("ofertas").insert({ lead_id: leadId, tipo_id: tipoId, cuota_centimos: centimos, cuotas: renueva ? 1 : cuotas, renueva, matricula_centimos: matricula, matricula_concepto: matricula ? concepto : null, prueba_dias: prueba, cada, periodo, dura_meses: dura, token, creada_por: user.id });
  if (error) return { error: "No se ha podido crear la oferta." };

  const h = await headers();
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? `https://${h.get("host")}`;
  const enlace = `${base}/oferta/${token}`;
  const en = lead.idioma === "en";
  const precio = renueva ? `${euro(centimos)} ${cadaTexto(cada, periodo, en)}${dura ? (en ? ` for ${dura} months` : ` durante ${dura} meses`) : ""}` : cuotas > 1 ? `${cuotas} ${en ? "monthly payments of" : "pagos mensuales de"} ${euro(centimos)}` : euro(centimos);
  const mas = [matricula ? `${concepto}: ${euro(matricula)}` : "", prueba ? (en ? `${prueba}-day free trial` : `${prueba} días de prueba gratis`) : ""].filter(Boolean).join(". ");
  const texto = (en ? `Hi ${lead.nombre}, this is your offer: ${tarifa.nombre}, ${precio}.` : `Hola ${lead.nombre}, esta es tu oferta: ${tarifa.nombre}, ${precio}.`) + (mas ? ` ${mas}.` : "");
  const enviado = await enviarCorreo(correoSimple({ para: correo, idioma: en ? "en" : "es", asunto: en ? "Your offer" : "Tu oferta", frase: texto, boton: { texto: en ? "See and accept the offer" : "Ver y aceptar la oferta", ruta: `/oferta/${token}` } }));

  const { data: estado } = await db.from("leads_estados").select("id, nombre").eq("entrenador_id", duenoId).ilike("nombre", "Oferta enviada").maybeSingle();
  if (estado) await db.from("leads").update({ estado_id: estado.id, actualizado_en: new Date().toISOString() }).eq("id", leadId);
  await db.from("leads_notas").insert({ lead_id: leadId, entrenador_id: duenoId, texto: `Oferta enviada: ${tarifa.nombre}, ${precio}`, estado_nombre: estado?.nombre ?? "", autor: user.email ?? "" });
  revalidatePath("/admin/leads");
  revalidatePath(`/admin/leads/${leadId}`);
  return { mensaje: enviado ? `Oferta enviada a ${correo}. También puedes mandarle este enlace:` : "No se ha podido mandar el correo. Copia este enlace y mándaselo tú:", enlace };
}

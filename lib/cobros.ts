import "server-only";
import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { aceptar, ofertaDe } from "@/lib/ofertas";
import { enviarCorreo } from "@/lib/email";
import { correoSimple } from "@/lib/plantillas-email";
import { stripeActivo } from "@/lib/stripe";
import { cadaTexto, PERIODOS } from "@/lib/periodos";
import { aCentimos } from "@/lib/formato";
import { euro } from "@/lib/dia";

export async function enlaceOferta(token: string) {
  const h = await headers();
  return `${process.env.NEXT_PUBLIC_SITE_URL || `https://${h.get("host")}`}/oferta/${token}`;
}

// Stripe o suscripción elegidos en el formulario. Devuelve null si es un pago suelto de los de siempre.
export async function cobroEspecial(f: FormData, persona: string, admin: string): Promise<{ error?: string; mensaje?: string } | null> {
  const periodo = PERIODOS.find((p) => p.v === f.get("cobro"));
  const conStripe = f.get("metodo") === "stripe";
  if (!periodo && !conStripe) return null;
  if (f.get("metodo") === "bizum") return { error: "Por Bizum no se pueden hacer suscripciones" };

  const db = createAdminClient();
  const tipoId = String(f.get("tipo") ?? "");
  const { data: tipo } = await db.from("tipos_bono").select("nombre, servicio, servicio2, precio_centimos").eq("id", tipoId).eq("activo", true).maybeSingle();
  if (!tipo) return { error: "Esa tarifa no está disponible" };
  if (conStripe && (tipo.servicio !== "online" || tipo.servicio2)) return { error: "Con Stripe solo se cobra el entrenamiento online" };
  if (conStripe && !stripeActivo()) return { error: "Stripe todavía no está activado" };
  const escrito = String(f.get("precio") ?? "").trim();
  const centimos = escrito ? aCentimos(escrito) : (tipo.precio_centimos as number);
  if (!Number.isFinite(centimos) || centimos < 50 || centimos > 1_000_000) return { error: "El importe no es válido (mínimo 0,50 €)" };

  // Solo vale el último enlace de esa tarifa.
  await db.from("ofertas").update({ estado: "anulada" }).eq("cliente_id", persona).eq("tipo_id", tipoId).eq("estado", "enviada");
  const token = randomBytes(24).toString("base64url");
  const { error } = await db.from("ofertas").insert({ cliente_id: persona, tipo_id: tipoId, cuota_centimos: centimos, cuotas: 1, renueva: !!periodo, cada: periodo?.cada ?? 1, periodo: periodo?.periodo ?? "meses", token, creada_por: admin });
  const o = error ? null : await ofertaDe(token);
  if (!o) return { error: "No se ha podido crear el cobro" };

  if (conStripe) {
    const en = o.leads.idioma === "en";
    const texto = `${en ? "Hi" : "Hola"} ${o.leads.nombre}`.trim() + `, ${en ? "here is your payment link" : "este es tu enlace de pago"}: ${tipo.nombre}, ${euro(centimos)}${periodo ? ` ${cadaTexto(periodo.cada, periodo.periodo, en)}` : ""}.`;
    const enviado = await enviarCorreo(correoSimple({ para: o.leads.email, idioma: en ? "en" : "es", asunto: en ? "Your payment link" : "Tu enlace de pago", frase: texto, boton: { texto: en ? "Pay" : "Pagar", ruta: `/oferta/${token}` } }));
    return { mensaje: enviado ? "Enlace de pago enviado. Se activará cuando pague" : "El correo no ha salido: copia el enlace en Pagos y mándaselo" };
  }

  const elegido = String(f.get("metodo"));
  const metodo = ["efectivo", "bizum", "transferencia", "tarjeta"].includes(elegido) ? elegido : "efectivo";
  const hecha = await aceptar(o, metodo, false);
  if (!hecha) return { error: "No se ha podido crear la suscripción" };
  if (f.get("pagado") !== "no") {
    const { data: p } = await db.from("pagos").select("id").eq("bono_id", hecha.bono).eq("estado", "pendiente").limit(1).maybeSingle();
    const dia = String(f.get("pagado_en") ?? "");
    if (p) await db.rpc("cobrar_pago", { p_pago: p.id, p_pagado_en: /^\d{4}-\d{2}-\d{2}$/.test(dia) ? `${dia}T12:00:00Z` : new Date().toISOString(), p_metodo: metodo, p_periodo: null, p_nota: null, p_admin: admin });
  }
  return { mensaje: "Suscripción activada" };
}

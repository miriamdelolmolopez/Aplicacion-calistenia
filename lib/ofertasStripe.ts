import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { aceptar, type Oferta } from "@/lib/ofertas";
import { stripe, type SesionPago } from "@/lib/stripe";
import { sumarPeriodo } from "@/lib/periodos";
import { avisarAdmin } from "@/lib/avisarAdmin";

// Con Stripe activado: la persona pone su tarjeta, se cobra el primer pago y, si son varios, se domicilia uno cada mes.
export function pagarOferta(o: Oferta, base: string) {
  const en = o.leads.idioma === "en";
  const varios = o.cuotas > 1;
  const mensual = varios || o.renueva;
  return stripe("checkout/sessions", {
    mode: mensual ? "subscription" : "payment",
    locale: en ? "en" : "es",
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "eur",
    "line_items[0][price_data][unit_amount]": String(o.cuota_centimos),
    "line_items[0][price_data][product_data][name]": varios ? `${o.tipos_bono.nombre} (${o.cuotas} ${en ? "monthly payments" : "pagos mensuales"})` : o.tipos_bono.nombre,
    ...(mensual ? { "line_items[0][price_data][recurring][interval]": varios || o.periodo === "meses" ? "month" : "week", "line_items[0][price_data][recurring][interval_count]": String(varios ? 1 : o.cada) } : {}),
    ...(o.matricula_centimos > 0 ? {
      "line_items[1][quantity]": "1",
      "line_items[1][price_data][currency]": "eur",
      "line_items[1][price_data][unit_amount]": String(o.matricula_centimos),
      "line_items[1][price_data][product_data][name]": o.matricula_concepto || (en ? "Joining fee" : "Matrícula"),
    } : {}),
    ...(mensual && o.prueba_dias > 0 ? { "subscription_data[trial_period_days]": String(o.prueba_dias) } : {}),
    "metadata[oferta_token]": o.token,
    customer_email: o.leads.email,
    success_url: `${base}/oferta/${o.token}?pago={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}/oferta/${o.token}`,
  });
}

// Da por cobrado el siguiente pago pendiente de esa oferta. «ref» es el identificador de Stripe: cada uno cuenta una sola vez.
async function cobrarSiguiente(bono: string, ref: string, admin: string | null) {
  const db = createAdminClient();
  const { data: ya } = await db.from("pagos").select("id").eq("stripe_id", ref).limit(1);
  if (ya?.length) return;
  const { data: p } = await db.from("pagos").select("id").eq("bono_id", bono).eq("estado", "pendiente").eq("es_matricula", false).order("cuota_n", { nullsFirst: true }).limit(1).maybeSingle();
  if (!p) return;
  const { error } = await db.rpc("cobrar_pago", { p_pago: p.id, p_pagado_en: new Date().toISOString(), p_metodo: "tarjeta", p_periodo: null, p_nota: null, p_admin: admin });
  if (!error) await db.from("pagos").update({ stripe_id: ref }).eq("id", p.id);
}

// La persona ha pagado en Stripe. Se puede llamar varias veces (al volver a la página y por el aviso de Stripe).
export async function completarOferta(s: SesionPago, o: Oferta): Promise<{ enlace?: string } | null> {
  if ((s.payment_status !== "paid" && s.payment_status !== "no_payment_required") || s.metadata?.oferta_token !== o.token) return null;
  const hecha = await aceptar(o, "tarjeta");
  if (!hecha) return null;
  const db = createAdminClient();
  if (o.matricula_centimos > 0) {
    const { data: m } = await db.from("pagos").select("id").eq("bono_id", hecha.bono).eq("es_matricula", true).eq("estado", "pendiente").maybeSingle();
    if (m) {
      const { error } = await db.rpc("cobrar_pago", { p_pago: m.id, p_pagado_en: new Date().toISOString(), p_metodo: "tarjeta", p_periodo: null, p_nota: null, p_admin: o.creada_por });
      if (!error) await db.from("pagos").update({ stripe_id: s.id + ":m" }).eq("id", m.id);
    }
  }
  // Con prueba gratis la primera cuota la cobra Stripe al terminar la prueba.
  if (!o.prueba_dias) await cobrarSiguiente(hecha.bono, s.id, o.creada_por);
  if (s.subscription) {
    await db.from("ofertas").update({ stripe_suscripcion: s.subscription }).eq("id", o.id);
    // La que se renueva sigue hasta que se cancele, o hasta que se cumpla su duración.
    if (o.renueva) {
      if (o.dura_meses) {
        const hasta = sumarPeriodo(new Date(Date.now() + o.prueba_dias * 864e5), o.dura_meses, "meses");
        hasta.setUTCDate(hasta.getUTCDate() - 1);
        await stripe("subscriptions/" + s.subscription, { cancel_at: String(Math.floor(hasta.getTime() / 1000)), proration_behavior: "none" });
      }
      return { enlace: hecha.enlace };
    }
    // En varios pagos se cancela sola después del último (quince días después de cobrarlo).
    const fin = new Date();
    fin.setMonth(fin.getMonth() + o.cuotas - 1);
    fin.setDate(fin.getDate() + 15 + o.prueba_dias);
    await stripe("subscriptions/" + s.subscription, { cancel_at: String(Math.floor(fin.getTime() / 1000)), proration_behavior: "none" });
  }
  return { enlace: hecha.enlace };
}

type Factura = { id: string; billing_reason?: string; subscription?: string; parent?: { subscription_details?: { subscription?: string } } };

// Cada mes Stripe avisa del cobro: se marca la siguiente cuota como pagada.
export async function cobroMensual(f: Factura) {
  const sub = f.subscription ?? f.parent?.subscription_details?.subscription;
  if (!sub || f.billing_reason !== "subscription_cycle") return;
  const db = createAdminClient();
  const { data: o } = await db.from("ofertas").select("id, bono_id, creada_por, renueva").eq("stripe_suscripcion", sub).maybeSingle();
  if (!o?.bono_id) return;
  let bono = o.bono_id as string;
  if (o.renueva) {
    // Primero se mira si este cobro ya está apuntado (Stripe puede avisar dos veces).
    const { data: ya } = await db.from("pagos").select("id").eq("stripe_id", f.id).limit(1);
    if (ya?.length) return;
    // Si la cuota de la tarifa actual sigue sin cobrar (el primer cobro tras la prueba), se cobra esa.
    const { data: debe } = await db.from("pagos").select("id").eq("bono_id", bono).eq("estado", "pendiente").eq("es_matricula", false).limit(1);
    if (!debe?.length) {
      const { data: hechas } = await db.rpc("renovar_suscripciones", { p_oferta: o.id });
      if (!hechas) return;
      const { data: nueva } = await db.from("ofertas").select("bono_id").eq("id", o.id).single();
      bono = nueva!.bono_id as string;
    }
  }
  await cobrarSiguiente(bono, f.id, o.creada_por as string | null);
  await db.rpc("reservar_fijas");
}

// La tarjeta ha fallado en un cobro: se avisa al equipo. Stripe lo reintenta según su configuración.
export async function cobroFallido(f: Factura) {
  const sub = f.subscription ?? f.parent?.subscription_details?.subscription;
  if (!sub) return;
  const { data } = await createAdminClient().from("ofertas").select("cliente_id, tipos_bono(nombre), leads(nombre, apellidos)").eq("stripe_suscripcion", sub).maybeSingle();
  const o = data as unknown as { cliente_id: string | null; tipos_bono: { nombre: string } | null } | null;
  if (!o?.cliente_id) return;
  const { data: p } = await createAdminClient().from("profiles").select("nombre, apellidos, email").eq("id", o.cliente_id).maybeSingle();
  const quien = `${p?.nombre ?? ""} ${p?.apellidos ?? ""}`.trim() || p?.email || "Un/a cliente";
  await avisarAdmin({ tipo: "admin_pago", titulo: "Ha fallado un cobro con tarjeta", frase: `${quien}: no se ha podido cobrar ${o.tipos_bono?.nombre ?? "su tarifa"}.`, ruta: `/admin/clientes/${o.cliente_id}?v=pagos`, ref: f.id });
}

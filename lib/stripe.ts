import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { administradoras } from "@/lib/avisos";
import { notificarApp } from "@/lib/notificaciones";

// Pago con tarjeta. Las claves van en la configuración del servidor, nunca en el código:
//   STRIPE_SECRET_KEY      para abrir la página de pago de Stripe
//   STRIPE_WEBHOOK_SECRET  para comprobar que el aviso de «pagado» viene de Stripe
export const stripeActivo = () => !!process.env.STRIPE_SECRET_KEY;

export type SesionPago = { id: string; url?: string; payment_status?: string; amount_total?: number; subscription?: string; metadata?: { user_id?: string; tipo_id?: string; oferta_token?: string } };

export async function stripe(ruta: string, datos?: Record<string, string>): Promise<SesionPago | null> {
  const r = await fetch("https://api.stripe.com/v1/" + ruta, {
    method: datos ? "POST" : "GET",
    headers: { Authorization: "Bearer " + process.env.STRIPE_SECRET_KEY },
    body: datos ? new URLSearchParams(datos) : undefined,
    cache: "no-store",
  });
  if (!r.ok) {
    console.warn("[stripe] respuesta %s", r.status);
    return null;
  }
  return r.json();
}

export function crearPago(p: { userId: string; tipoId: string; nombre: string; centimos: number; correo?: string; base: string; en: boolean }) {
  return stripe("checkout/sessions", {
    mode: "payment",
    locale: p.en ? "en" : "es",
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "eur",
    "line_items[0][price_data][unit_amount]": String(p.centimos),
    "line_items[0][price_data][product_data][name]": p.nombre,
    "metadata[user_id]": p.userId,
    "metadata[tipo_id]": p.tipoId,
    ...(p.correo ? { customer_email: p.correo } : {}),
    success_url: p.base + "/servicios?pago={CHECKOUT_SESSION_ID}",
    cancel_url: p.base + "/servicios",
  });
}

export const leerPago = (id: string) => (/^cs_[A-Za-z0-9_]+$/.test(id) ? stripe("checkout/sessions/" + id) : Promise.resolve(null));

export function firmaValida(cuerpo: string, cabecera: string, secreto: string): boolean {
  const partes = cabecera.split(",").map((x) => x.split("="));
  const t = partes.find(([k]) => k === "t")?.[1];
  if (!t || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const buena = Buffer.from(createHmac("sha256", secreto).update(`${t}.${cuerpo}`).digest("hex"));
  return partes.some(([k, v]) => k === "v1" && v.length === buena.length && timingSafeEqual(Buffer.from(v), buena));
}

// Activa el bono de un pago ya cobrado. Se puede llamar varias veces: solo cuenta una.
export async function activar(s: SesionPago): Promise<boolean> {
  const { user_id, tipo_id } = s.metadata ?? {};
  if (s.payment_status !== "paid" || !user_id || !tipo_id) return false;
  const db = createAdminClient();
  const { data, error } = await db.rpc("activar_pago_stripe", { p_user: user_id, p_tipo: tipo_id, p_precio: s.amount_total, p_stripe: s.id });
  if (!error && !data) return true; // ya estaba activado
  const [{ data: p }, admins] = await Promise.all([db.from("profiles").select("nombre, apellidos").eq("id", user_id).maybeSingle(), administradoras("admin_avisa_reserva")]);
  const quien = [p?.nombre, p?.apellidos].filter(Boolean).join(" ");
  await notificarApp(admins.map((a) => a.id), {
    tipo: "admin_pago",
    titulo: error ? `Pago cobrado SIN activar: ${quien}` : `Pago con tarjeta: ${quien}`,
    cuerpo: error ? "Revisa su ficha y añade la tarifa a mano." : undefined,
    enlace: `/admin/clientes/${user_id}?v=pagos`,
    ref: s.id,
  });
  if (error) console.warn("[stripe] no se pudo activar: %s", error.message);
  return !error;
}

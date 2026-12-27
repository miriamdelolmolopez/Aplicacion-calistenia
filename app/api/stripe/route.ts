import { NextResponse } from "next/server";
import { activar, firmaValida, type SesionPago } from "@/lib/stripe";
import { ofertaDe } from "@/lib/ofertas";
import { cobroFallido, cobroMensual, completarOferta } from "@/lib/ofertasStripe";

// Stripe llama aquí cuando alguien paga.
export async function POST(peticion: Request) {
  const secreto = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secreto) return new NextResponse("Sin configurar", { status: 503 });
  const cuerpo = await peticion.text();
  if (!firmaValida(cuerpo, peticion.headers.get("stripe-signature") ?? "", secreto)) return new NextResponse("Firma no válida", { status: 400 });
  const evento = JSON.parse(cuerpo) as { type: string; data: { object: SesionPago } };
  if (evento.type === "checkout.session.completed" || evento.type === "checkout.session.async_payment_succeeded") {
    const s = evento.data.object;
    const oferta = s.metadata?.oferta_token ? await ofertaDe(s.metadata.oferta_token) : null;
    if (oferta) await completarOferta(s, oferta);
    else await activar(s);
  }
  if (evento.type === "invoice.paid") await cobroMensual(evento.data.object as unknown as Parameters<typeof cobroMensual>[0]);
  if (evento.type === "invoice.payment_failed") await cobroFallido(evento.data.object as unknown as Parameters<typeof cobroFallido>[0]);
  return NextResponse.json({ recibido: true });
}

import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { aceptar, caducada, ofertaDe } from "@/lib/ofertas";
import { completarOferta, pagarOferta } from "@/lib/ofertasStripe";
import { leerPago, stripeActivo } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { euro } from "@/lib/dia";
import { cadaTexto } from "@/lib/periodos";
import { volver } from "@/lib/volver";
import { Boton } from "../../Cliente";

export const metadata = { title: "Tu oferta · CalisCoach", robots: { index: false } };

// Con tarjeta solo se cobra el entrenamiento online; el presencial se paga a Miriam.
const conTarjeta = (o: { tipos_bono: { servicio: string; servicio2: string | null } }) => stripeActivo() && o.tipos_bono.servicio === "online" && !o.tipos_bono.servicio2;

async function enviar(f: FormData) {
  "use server";
  const o = await ofertaDe(String(f.get("token") ?? ""));
  if (!o || o.estado !== "enviada" || caducada(o)) notFound();
  const en = o.leads.idioma === "en";
  if (conTarjeta(o)) {
    const h = await headers();
    const base = process.env.NEXT_PUBLIC_SITE_URL ?? `https://${h.get("host")}`;
    const s = await pagarOferta(o, base);
    if (!s?.url) volver(`/oferta/${o.token}`, en ? "The payment page could not be opened" : "No se ha podido abrir la página de pago");
    redirect(s.url);
  }
  // Sin pago con tarjeta activado: se acepta y los pagos quedan pendientes.
  const { data: forma } = await createAdminClient().from("formas_pago").select("clave").eq("activa", true).order("orden").limit(1).maybeSingle();
  const hecha = await aceptar(o, (forma?.clave as string) ?? "transferencia");
  if (!hecha) volver(`/oferta/${o.token}`, en ? "It could not be accepted" : "No se ha podido aceptar");
  redirect(`/oferta/${o.token}${hecha.enlace ? `?alta=${encodeURIComponent(hecha.enlace)}` : ""}`);
}

export default async function PaginaOferta({ params, searchParams }: PageProps<"/oferta/[token]">) {
  const { token } = await params;
  let o = await ofertaDe(token);
  if (!o) notFound();
  const sp = await searchParams;
  let enlace = typeof sp.alta === "string" && sp.alta.startsWith("/auth/confirmar?") ? sp.alta : "";
  // Al volver de Stripe se comprueba el pago.
  if (typeof sp.pago === "string" && stripeActivo() && o.estado === "enviada") {
    const s = await leerPago(sp.pago);
    if (s) {
      const hecha = await completarOferta(s, o);
      // Se recarga limpia: en la misma carga la oferta aún se leería como sin aceptar.
      if (hecha) redirect(`/oferta/${token}${hecha.enlace ? `?alta=${encodeURIComponent(hecha.enlace)}` : ""}`);
      o = (await ofertaDe(token))!;
    }
  }
  const en = o.leads.idioma === "en";
  const t = (es: string, ing: string) => (en ? ing : es);
  const varios = o.cuotas > 1;

  const periodo = o.renueva ? cadaTexto(o.cada, o.periodo, en) : t("al mes", "a month");
  const prueba = o.prueba_dias;
  const primera = new Intl.DateTimeFormat(en ? "en-GB" : "es-ES", { day: "numeric", month: "long", timeZone: "Europe/Madrid" }).format(new Date(Date.now() + prueba * 864e5));
  const hoyPaga = o.matricula_centimos + (prueba ? 0 : o.cuota_centimos);

  if (o.estado === "aceptada" || o.estado === "aceptando") {
    return (
      <>
        <h1>{t("¡Hecho!", "Done!")}</h1>
        <p>{enlace ? t("Has aceptado la oferta. Elige tu contraseña para entrar en CalisCoach.", "You have accepted the offer. Choose your password to sign in to CalisCoach.") : t("Has aceptado la oferta. Revisa tu correo para entrar en CalisCoach.", "You have accepted the offer. Check your email to sign in to CalisCoach.")}</p>
        {enlace && <p><a className="b ancho" href={enlace}>{t("Crear mi contraseña", "Create my password")}</a></p>}
        <p><Link className="atras" href="/entrar">{t("Entrar en CalisCoach", "Sign in to CalisCoach")}</Link></p>
      </>
    );
  }
  if (o.estado === "anulada" || caducada(o)) {
    return (
      <>
        <h1>{t("Esta oferta ya no está disponible", "This offer is no longer available")}</h1>
        <p>{t("Pídenos una nueva.", "Ask us for a new one.")}</p>
      </>
    );
  }
  return (
    <>
      <h1>{t("Hola", "Hi")} {o.leads.nombre}</h1>
      <p>{t("Esta es tu oferta:", "This is your offer:")}</p>
      <div className="tarj">
        <b style={{ display: "block" }}>{o.tipos_bono.nombre}</b>
        {o.tipos_bono.descripcion && <p><small>{o.tipos_bono.descripcion}</small></p>}
        <p style={{ fontSize: 28, fontWeight: 700, margin: "8px 0 0" }}>{euro(o.cuota_centimos)}{(varios || o.renueva) && <small> {periodo}</small>}</p>
        <small>{o.renueva ? (o.dura_meses ? t(`Se renueva sola durante ${o.dura_meses} meses.`, `Renews automatically for ${o.dura_meses} months.`) : t("Se renueva sola, hasta que pidas la baja.", "Renews automatically until you cancel.")) : varios ? t(`${o.cuotas} pagos, uno cada mes. Total: ${euro(o.cuota_centimos * o.cuotas)}`, `${o.cuotas} payments, one a month. Total: ${euro(o.cuota_centimos * o.cuotas)}`) : t("Un solo pago", "A single payment")}</small>
        {(o.matricula_centimos > 0 || prueba > 0) && (
          <div style={{ marginTop: 10 }}>
            {prueba > 0 && <p><b>{t(`${prueba} días de prueba gratis`, `${prueba}-day free trial`)}</b></p>}
            {o.matricula_centimos > 0 && <p>{o.matricula_concepto}: {euro(o.matricula_centimos)}</p>}
            <p>{t("Hoy", "Today")}: <b>{euro(hoyPaga)}</b>{prueba > 0 && <> · {t("el", "on")} {primera}: <b>{euro(o.cuota_centimos)}</b></>}</p>
          </div>
        )}
      </div>
      {conTarjeta(o) && o.renueva && <p><small>{t(`Al aceptar pones tu tarjeta y autorizas un cobro de ${euro(o.cuota_centimos)} ${periodo}.`, `By accepting you enter your card and authorise a charge of ${euro(o.cuota_centimos)} ${periodo}.`)}</small></p>}
      {conTarjeta(o) && varios && <p><small>{t(`Al aceptar pones tu tarjeta y autorizas ${o.cuotas} cobros mensuales de ${euro(o.cuota_centimos)}.`, `By accepting you enter your card and authorise ${o.cuotas} monthly charges of ${euro(o.cuota_centimos)}.`)}</small></p>}
      <form action={enviar}>
        <input type="hidden" name="token" value={o.token} />
        <Boton clase="b ancho">{conTarjeta(o) ? t("Aceptar y pagar", "Accept and pay") : t("Aceptar la oferta", "Accept the offer")}</Boton>
      </form>
    </>
  );
}

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { yo } from "@/lib/yo";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { euro } from "@/lib/dia";
import { uuid, volver } from "@/lib/volver";
import { activar, crearPago, leerPago, stripeActivo } from "@/lib/stripe";
import { Fila, Lista } from "../ui";
import { Boton } from "../Cliente";

// Con tarjeta solo pagan alumnos/as actuales: la primera vez la plaza la aprueba Miriam.
const puedePagar = (rol: string) => rol === "alumno" || rol === "admin";

async function pagar(f: FormData) {
  "use server";
  const q = await yo();
  if (!puedePagar(q.rol)) volver("/servicios", q.t("Tu primer pago es por Bizum, transferencia o efectivo", "Your first payment is by Bizum, bank transfer or cash"));
  if (!stripeActivo()) volver("/servicios", q.t("El pago con tarjeta todavía no está activado", "Card payment is not turned on yet"));
  const { data: s } = await createAdminClient().from("tipos_bono").select("id, nombre, precio_centimos").eq("id", uuid(f, "id")).eq("activo", true).eq("pago_online", true).gt("precio_centimos", 0).maybeSingle();
  if (!s) volver("/servicios", q.t("Ese servicio no se puede pagar así", "That service can't be paid this way"));
  const h = await headers();
  const { data } = await (await createClient()).auth.getClaims();
  const pago = await crearPago({
    userId: q.id, tipoId: s.id, nombre: s.nombre, centimos: s.precio_centimos, en: q.en,
    correo: data?.claims?.email as string | undefined,
    base: process.env.NEXT_PUBLIC_SITE_URL || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`,
  });
  if (!pago?.url) volver("/servicios", q.t("No se ha podido abrir el pago", "Could not open the payment"));
  redirect(pago.url);
}

export default async function Servicios({ searchParams }: PageProps<"/servicios">) {
  const q = await yo();
  const { t } = q;
  const db = createAdminClient();

  // Al volver de Stripe se comprueba el pago (además del aviso que manda Stripe).
  const vuelta = (await searchParams).pago;
  let aviso = "";
  if (typeof vuelta === "string" && stripeActivo()) {
    const s = await leerPago(vuelta);
    if (s?.metadata?.user_id === q.id) aviso = (await activar(s)) ? t("Pago recibido. Ya lo tienes activado.", "Payment received. It is now active.") : t("Pago en proceso. Miriam lo revisará.", "Payment being processed. Miriam will check it.");
  }

  const [{ data }, { data: tipos }] = await Promise.all([
    db.from("tipos_bono").select("*").eq("activo", true).gt("precio_centimos", 0).order("orden"),
    db.from("tipos_clase").select("id, nombre, servicio").eq("activo", true).order("orden"),
  ]);
  const clasesDe = (s: { servicio: string; tipos_clase_permitidos: string[] | null }) =>
    s.servicio === "online" ? [t("Entrenamiento online con tu rutina", "Online training with your routine")]
      : (tipos ?? []).filter((c) => (s.tipos_clase_permitidos?.length ? s.tipos_clase_permitidos.includes(c.id) : c.servicio === s.servicio)).map((c) => c.nombre);
  return (
    <>
      <h1>{t("Servicios", "Services")}</h1>
      {aviso && <p className="tarj" role="status">{aviso}</p>}
      <Lista>
        {(data ?? []).map((s) => {
          const resumen = s.servicio === "online" ? t("Entrenamiento online", "Online training") : `${s.clases} ${s.clases === 1 ? t("clase", "class") : t("clases", "classes")} · ${s.validez_dias} ${t("días", "days")}`;
          const clases = clasesDe(s);
          return (
            <div className="tarifa" key={s.id}>
              <details>
                <summary><div><b>{s.nombre}</b><small>{resumen}</small></div><b>{euro(s.precio_centimos)}</b><span className="flecha" aria-hidden="true">▾</span></summary>
                <div className="mas">
                  {(s.descripcion) && <p>{s.descripcion}</p>}
                  {s.servicio !== "online" && <p>{t("Incluye", "Includes")}: {resumen.replace(" · ", t(", para usar en ", ", to use within "))}.</p>}
                  {clases.length > 0 && <p>{t("Sirve para", "Valid for")}: {clases.join(", ")}.</p>}
                  {s.pago_online !== false && (puedePagar(q.rol) ? (
                    <form action={pagar}><input type="hidden" name="id" value={s.id} /><Boton>{t("Pagar", "Pay")}</Boton></form>
                  ) : (
                    <details>
                      <summary className="b">{t("Pagar", "Pay")}</summary>
                      <p>{t("Tu primer pago se hace por Bizum, transferencia o efectivo, cuando Miriam confirme tu plaza. Los siguientes pagos puedes hacerlos en CalisCoach o por esos mismos medios.", "Your first payment is by Bizum, bank transfer or cash, once Miriam confirms your place. Later payments can be made in CalisCoach or by those same methods.")}</p>
                    </details>
                  ))}
                </div>
              </details>
            </div>
          );
        })}
      </Lista>
      <h2>{t("Otras formas de pago", "Other ways to pay")}</h2>
      <Lista><Fila t={t("Habla con Miriam", "Talk to Miriam")} s={t("Efectivo, Bizum o transferencia.", "Cash, Bizum or bank transfer.")} /></Lista>
    </>
  );
}

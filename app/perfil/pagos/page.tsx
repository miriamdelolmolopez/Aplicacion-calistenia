import { yo } from "@/lib/yo";
import { createAdminClient } from "@/lib/supabase/admin";
import { euro, fecha } from "@/lib/dia";
import { Atras, Fila, Lista } from "../../ui";

export default async function MisPagos() {
  const q = await yo();
  const { t } = q;
  const { data } = await createAdminClient().from("pagos").select("id, importe_centimos, metodo, estado, creado_en, pagado_en, bonos!pagos_bono_id_fkey(tipos_bono(nombre))").eq("user_id", q.id).neq("estado", "anulado").order("creado_en", { ascending: false });
  return (
    <>
      <Atras href="/perfil" t={t("Perfil", "Profile")} />
      <h1>{t("Mis pagos", "My payments")}</h1>
      <Lista vacio={t("Todavía no hay pagos", "No payments yet")}>
        {((data ?? []) as unknown as { id: string; importe_centimos: number; metodo: string; estado: string; creado_en: string; pagado_en: string | null; bonos: { tipos_bono: { nombre: string } | null } | null }[]).map((p) => (
          <Fila key={p.id} t={p.bonos?.tipos_bono?.nombre ?? t("Pago", "Payment")} s={p.estado === "pagado" ? `${fecha(p.pagado_en ?? p.creado_en, q.en)} · ${p.metodo}` : t("Pendiente de pago", "Pending")}
            d={<><b>{euro(p.importe_centimos)}</b></>} />
        ))}
      </Lista>
    </>
  );
}

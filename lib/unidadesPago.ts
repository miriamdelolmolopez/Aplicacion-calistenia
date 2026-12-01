import type { createAdminClient } from "@/lib/supabase/admin";

type Admin = ReturnType<typeof createAdminClient>;

// Cobrar varias unidades de una tarifa en un solo pago necesita las columnas del SQL 107 (pagos.unidades y bonos.pago_id).
export async function faltaPrepararUnidades(admin: Admin): Promise<boolean> {
  const [{ error: faltaPago }, { error: faltaBono }] = await Promise.all([admin.from("pagos").select("unidades").limit(1), admin.from("bonos").select("pago_id").limit(1)]);
  return !!(faltaPago || faltaBono);
}

// El primer bono y su pago ya están creados (crear_bono, con el importe de todas las unidades juntas).
// Aquí se anota cuántas unidades son en el pago y se crean los bonos de más: quedan en cola detrás del primero.
// Devuelve un aviso si algo no se pudo crear (vacío si todo fue bien).
export async function crearUnidadesExtra(admin: Admin, p: { userId: string; tipoId: string; bonoId: string; cantidad: number; adminId: string }): Promise<string> {
  const { data: tarifa } = await admin.from("tipos_bono").select("nombre, servicio, servicio2, clases, clases2, validez_dias, validez_dias2").eq("id", p.tipoId).maybeSingle();
  const { data: pago } = await admin.from("pagos").select("id").eq("bono_id", p.bonoId).maybeSingle();
  if (!tarifa || !pago) return ` Ojo: no se han podido crear los ${p.cantidad - 1} bonos de más; añádelos a mano.`;

  await admin.from("pagos").update({ unidades: p.cantidad }).eq("id", pago.id);
  let creados = 1;
  for (let n = 2; n <= p.cantidad; n++) {
    const piezas = [{ servicio: tarifa.servicio as string, clases: tarifa.clases as number, validez: tarifa.validez_dias as number, nota: tarifa.nombre as string }];
    if (tarifa.servicio2) piezas.push({ servicio: tarifa.servicio2 as string, clases: tarifa.clases2 as number, validez: (tarifa.validez_dias2 ?? tarifa.validez_dias) as number, nota: `${tarifa.nombre} (combo)` });
    let fallo = false;
    for (const pz of piezas) {
      const { data: extra, error } = await admin
        .from("bonos")
        .insert({ user_id: p.userId, tipo_bono_id: p.tipoId, servicio: pz.servicio, clases_total: pz.clases, clases_restantes: pz.clases, validez_dias: pz.validez, pago_id: pago.id })
        .select("id")
        .single();
      if (error || !extra) {
        fallo = true;
        break;
      }
      await admin.from("movimientos_bono").insert({ bono_id: extra.id, tipo: "alta", clases: pz.clases, nota: `${pz.nota} (unidad ${n} de ${p.cantidad})`, creado_por: p.adminId });
    }
    if (fallo) break;
    creados++;
  }
  await admin.rpc("refrescar_bonos", { p_user: p.userId });
  return creados < p.cantidad ? ` Ojo: solo se han creado ${creados} de ${p.cantidad} bonos; añade el resto a mano.` : "";
}

import { NextResponse } from "next/server";
import { dibujarFactura } from "@/lib/facturaPdf";
import { textoNumeroFactura } from "@/lib/facturas";
import { claveDia, sumarDias } from "@/lib/fechas";
import { titular } from "@/lib/titular";
import { nombresFormas } from "@/lib/formasPago";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const MESES = {
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};

type FilaFactura = { serie: string; anio: number; numero: number; emitida_en: string; base_centimos: number | null; iva_centimos: number | null; cliente_nombre: string | null; concepto: string | null; cantidad: number | null; precio_centimos: number | null; descuento_porcentaje: number | null; descuento_centimos: number | null };
const CAMPOS = "serie, anio, numero, emitida_en, base_centimos, iva_centimos, cliente_nombre, concepto, cantidad, precio_centimos, descuento_porcentaje, descuento_centimos";

// Factura de un pago cobrado: simplificada (FS-AAAA-NNN), o completa (F-AAAA-NNN) si llega a 400 €. Solo la administradora puede bajarlas.
// Los datos de la clienta solo salen si el total llega a 400 €.
// Si el pago se anuló después de facturarse, esta misma dirección da la factura rectificativa (FR-AAAA-NNN);
// con ?tipo=original se descarga la factura original.
export async function GET(peticion: Request, contexto: { params: Promise<{ id: string }> }) {
  const { id } = await contexto.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("No encontrado", { status: 404 });

  // Se pregunta con la sesión de quien lo pide: las reglas de seguridad solo le devuelven sus propios pagos.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse("No has iniciado sesión", { status: 401 });
  // Las facturas las ve solo la administradora; el alumnado ve sus pagos, sin descargar nada.
  const { data: quien } = await createAdminClient().from("profiles").select("rol").eq("id", user.id).maybeSingle();
  if (!quien || !["admin", "coach"].includes(quien.rol as string)) return new NextResponse("No encontrado", { status: 404 });
  const { data: pago } = await supabase
    .from("pagos")
    .select("id, user_id, bono_id, importe_centimos, persona_nombre, importe_original_centimos, descuento_centimos, metodo, estado, pagado_en, creado_en, periodo, nota")
    .eq("id", id)
    .maybeSingle();
  if (!pago || !["pagado", "anulado"].includes(pago.estado as string)) return new NextResponse("No encontrado", { status: 404 });

  const admin = createAdminClient();
  // El número se da al cobrar; si por lo que sea faltara, se da ahora.
  let { data: original } = await admin.from("facturas").select(CAMPOS).eq("pago_id", id).eq("tipo", "normal").maybeSingle<FilaFactura>();
  if (!original && pago.estado === "pagado") {
    await admin.rpc("emitir_factura", { p_pago: id });
    original = (await admin.from("facturas").select(CAMPOS).eq("pago_id", id).eq("tipo", "normal").maybeSingle<FilaFactura>()).data;
  }
  if (!original) return new NextResponse("Este pago no llegó a facturarse", { status: 404 });
  // Pago anulado: se baja la rectificativa (que anula la original), salvo que se pida la original.
  const rectificativa = pago.estado === "anulado" && new URL(peticion.url).searchParams.get("tipo") !== "original";
  const factura = rectificativa ? (await admin.from("facturas").select(CAMPOS).eq("pago_id", id).eq("tipo", "rectificativa").maybeSingle<FilaFactura>()).data : original;
  if (!factura) return new NextResponse("No se ha podido emitir la factura", { status: 500 });
  const numeroFactura = textoNumeroFactura(factura);
  const signo = rectificativa ? -1 : 1;
  const [{ data: perfil }, { data: bono }, formas] = await Promise.all([
    pago.user_id ? admin.from("profiles").select("nombre, apellidos, email, idioma").eq("id", pago.user_id).maybeSingle() : Promise.resolve({ data: null }),
    pago.bono_id ? admin.from("bonos").select("activo_desde, validez_dias, tipos_bono(nombre, iva_porcentaje)").eq("id", pago.bono_id).maybeSingle() : Promise.resolve({ data: null }),
    nombresFormas().catch(() => ({}) as Record<string, string>),
  ]);
  const idioma: "es" | "en" = perfil?.idioma === "en" ? "en" : "es";
  const es = idioma === "es";
  const tipo = (bono as { tipos_bono?: { nombre?: string; iva_porcentaje?: number } | null } | null)?.tipos_bono;
  const iva = tipo?.iva_porcentaje ?? 21;
  const total = (pago.importe_centimos as number) * signo;
  // Si la factura guarda su base e IVA, se usan tal cual; si no, se calculan.
  const base = factura.base_centimos !== null ? factura.base_centimos : Math.round(total / (1 + iva / 100));
  const cuota = factura.iva_centimos !== null ? factura.iva_centimos : total - base;
  const concepto = factura.concepto || (tipo?.nombre ?? (pago.nota as string | null) ?? (es ? "Pago" : "Payment"));
  const cliente = original.cliente_nombre || [perfil?.nombre, perfil?.apellidos].filter(Boolean).join(" ") || (pago.persona_nombre as string | null) || perfil?.email || "";
  const periodo = pago.periodo as string | null;
  const mes = periodo && /^[0-9]{4}-[0-9]{2}$/.test(periodo) ? `${MESES[idioma][Number(periodo.slice(5)) - 1]} ${periodo.slice(0, 4)}` : null;
  // Lo que cubre el pago: desde que empieza la tarifa hasta que se acaban los días que se pagan (los días de cortesía que se regalen después no cuentan).
  const infoBono = bono as { activo_desde?: string | null; validez_dias?: number | null } | null;
  const cubre =
    infoBono?.activo_desde && infoBono.validez_dias
      ? (() => {
          const desde = claveDia(infoBono.activo_desde);
          const hasta = sumarDias(desde, infoBono.validez_dias - 1);
          const corta = (dia: string) => new Intl.DateTimeFormat(es ? "es-ES" : "en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(new Date(`${dia}T12:00:00Z`));
          return `${corta(desde)} – ${corta(hasta)}`;
        })()
      : null;
  const conCliente = factura.serie === "F" || Math.abs(total) >= 40000;
  // Línea de la factura: la que se guardó al emitirla; si no, se saca del pago (precio antes del descuento, con IVA incluido).
  // Unidades del pago (si la base todavía no tiene esa columna, se toma 1).
  const { data: filaUnidades } = await admin.from("pagos").select("unidades").eq("id", id).maybeSingle();
  const unidades = Number((filaUnidades as { unidades?: number } | null)?.unidades) || 1;
  const cantidad = factura.cantidad ?? unidades;
  const descPago = (pago.descuento_centimos as number) > 0 && pago.importe_original_centimos !== null;
  const subtotal = factura.precio_centimos !== null ? factura.precio_centimos * cantidad : (descPago ? (pago.importe_original_centimos as number) * signo : total);
  const precio = factura.precio_centimos !== null ? factura.precio_centimos : Math.round(subtotal / cantidad);
  const descImporte = factura.descuento_centimos !== null ? factura.descuento_centimos : subtotal - total;
  const descPct = factura.descuento_porcentaje !== null ? factura.descuento_porcentaje : subtotal !== 0 ? Math.round((Math.abs(descImporte) / Math.abs(subtotal)) * 100) : 0;

  const bytes = await dibujarFactura({
    numero: numeroFactura,
    rectificativa,
    rectificaA: rectificativa ? textoNumeroFactura(original) : null,
    motivo: rectificativa ? (es ? "Anulación del pago" : "Payment cancelled") : null,
    fechaEmision: factura.emitida_en,
    emisor: await titular(),
    cliente: cliente && conCliente ? { nombre: cliente } : null,
    concepto,
    cantidad,
    precio,
    subtotal,
    ivaPorcentaje: iva,
    base,
    iva: cuota,
    total,
    descuento: descImporte !== 0 ? { porcentaje: descPct, importe: descImporte } : null,
    fechaPago: (pago.pagado_en as string | null) ?? (pago.creado_en as string),
    formaPago: (formas as Record<string, string>)[pago.metodo as string] ?? (pago.metodo as string),
    mes,
    cubre,
    idioma,
  });
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${claveDia(factura.emitida_en)} ${numeroFactura}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}

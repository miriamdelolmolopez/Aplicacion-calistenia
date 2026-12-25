import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { admin, exigirDuenoDe } from "@/lib/yo";
import { volver, texto, uuid } from "@/lib/volver";
import { anotar } from "@/lib/historial";
import { instanteMadrid } from "@/lib/fechas";
import { clave, hora, hoy, euro } from "@/lib/dia";
import { todasLasFormas } from "@/lib/formasPago";
import { Atras } from "../../../ui";
import { Boton } from "../../../Cliente";

const destino = (de: string, persona: string | null) => (de === "ficha" && persona ? `/admin/clientes/${persona}?v=pagos` : "/admin/pagos");

async function guardar(f: FormData) {
  "use server";
  const q = await admin("Clientes", "editar");
  const id = uuid(f, "id");
  await exigirDuenoDe(q, "pagos", id);
  const { data: p } = await q.db.from("pagos").select("*").eq("id", id).maybeSingle();
  if (!p || p.estado === "anulado") notFound();
  const de = texto(f, "de");
  const aqui = `/admin/pagos/${id}?de=${de}`;
  const importe = Math.round(Number(texto(f, "importe").replace(",", ".")) * 100);
  if (!Number.isFinite(importe) || importe < 0 || importe > 10_000_000 || !texto(f, "importe")) volver(aqui, "El importe no es válido");
  const cambiaImporte = importe !== p.importe_centimos;
  const cambios: Record<string, unknown> = {};
  if (p.estado === "pagado") {
    const cuando = instanteMadrid(texto(f, "fecha"), texto(f, "hora"));
    if (!cuando) volver(aqui, "La fecha o la hora no son válidas");
    cambios.pagado_en = cuando.toISOString();
    cambios.metodo = texto(f, "metodo", 40) || p.metodo;
    if (p.periodo) cambios.periodo = texto(f, "fecha").slice(0, 7);
  }
  const total = { importe_centimos: importe, importe_original_centimos: importe + (p.descuento_centimos ?? 0) };

  let error;
  if (cambiaImporte && p.estado === "pagado") {
    if (p.stripe_id) volver(aqui, "Es un cobro con tarjeta por internet: el importe no se puede cambiar aquí");
    // La factura ya emitida no se puede retocar: se anula (sale la rectificativa) y se hace un cobro nuevo con su factura.
    const copia: Record<string, unknown> = { ...p, ...cambios, ...total };
    delete copia.id;
    delete copia.creado_en;
    const nuevo = await q.db.from("pagos").insert(copia).select("id").single();
    error = nuevo.error;
    if (!error) {
      error = (await q.db.rpc("anular_pago", { p_pago: id, p_nota: "Importe corregido", p_admin: q.id })).error;
      // Si no se puede anular el antiguo, se quita el nuevo para no cobrar dos veces.
      if (error) await q.db.rpc("anular_pago", { p_pago: nuevo.data!.id, p_nota: "No se pudo corregir", p_admin: q.id });
    }
  } else {
    error = (await q.db.from("pagos").update(cambiaImporte ? { ...cambios, ...total } : cambios).eq("id", id)).error;
  }
  await anotar("Editó un pago", { persona: p.user_id as string | undefined, detalle: cambiaImporte ? `${euro(p.importe_centimos)} → ${euro(importe)}` : undefined, si: !error });
  volver(error ? aqui : destino(de, p.user_id as string | null), error ? "No se ha podido guardar" : "Pago guardado");
}

export default async function EditarPago({ params, searchParams }: PageProps<"/admin/pagos/[id]">) {
  const q = await admin("Clientes", "editar");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  await exigirDuenoDe(q, "pagos", id);
  const de = String((await searchParams).de ?? "");
  const [{ data: p }, formas] = await Promise.all([
    q.db.from("pagos").select("user_id, importe_centimos, metodo, estado, pagado_en, creado_en, persona_nombre, profiles!pagos_user_id_fkey(nombre, apellidos, email), bonos!pagos_bono_id_fkey(tipos_bono(nombre))").eq("id", id).maybeSingle(),
    todasLasFormas(),
  ]);
  if (!p) notFound();
  if (p.estado === "anulado") redirect("/admin/pagos");
  const x = p as unknown as { user_id: string | null; importe_centimos: number; metodo: string; estado: string; pagado_en: string | null; creado_en: string; persona_nombre: string | null; profiles: { nombre: string | null; apellidos: string | null; email: string | null } | null; bonos: { tipos_bono: { nombre: string } | null } | null };
  const nombre = [x.profiles?.nombre, x.profiles?.apellidos].filter(Boolean).join(" ") || x.profiles?.email || x.persona_nombre || "Cliente borrado/a";
  const pagado = x.estado === "pagado";
  const cuando = x.pagado_en ?? x.creado_en;
  return (
    <>
      <Atras href={destino(de, x.user_id)} t={de === "ficha" ? "Volver al cliente" : "Pagos"} />
      <h1>Editar pago</h1>
      <p><small>{x.user_id ? <Link href={`/admin/clientes/${x.user_id}`}>{nombre}</Link> : nombre} · {x.bonos?.tipos_bono?.nombre ?? "Pago"} · {pagado ? "cobrado" : "pendiente de cobrar"}</small></p>
      <form action={guardar}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="de" value={de} />
        <label className="c">Importe (€)<input name="importe" required inputMode="decimal" defaultValue={String(x.importe_centimos / 100).replace(".", ",")} /></label>
        {pagado && (
          <>
            <div className="dos">
              <label className="c">Día del pago<input type="date" name="fecha" required max={hoy()} defaultValue={clave(cuando)} /></label>
              <label className="c">Hora<input type="time" name="hora" required defaultValue={hora(cuando)} /></label>
            </div>
            <label className="c">Forma de pago<select name="metodo" defaultValue={x.metodo}>{formas.filter((m) => m.activa || m.clave === x.metodo).map((m) => <option key={m.clave} value={m.clave}>{m.nombre}</option>)}</select></label>
            <p><small>Si cambias el importe, se anula la factura anterior (sale su rectificativa) y se emite una nueva.</small></p>
          </>
        )}
        <Boton clase="b ancho">Guardar</Boton>
      </form>
    </>
  );
}

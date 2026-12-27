import Ordenable from "../../../Ordenar";
import Link from "next/link";
import { admin } from "@/lib/yo";
import { Pestanas } from "../../../ui";
import { TABS_RESERVAS } from "../tabs";
import { Boton } from "../../../Cliente";
import { duplicarTipo, eliminarTipo, guardarRecuperacion } from "./acciones";

export default async function TiposReserva() {
  const { db } = await admin("Reservas");
  const { data } = await db.from("tipos_clase").select("id, nombre, duracion_min, plazas_max, ubicacion, color").order("orden").order("nombre");
  const { data: plazo } = await db.from("ajustes").select("valor").eq("clave", "recuperacion_dias").maybeSingle();
  return (
    <>
      <h1>Reservas</h1>
      <Pestanas actual="tipos" items={TABS_RESERVAS} />
      <Link className="b" href="/admin/reservas/tipos/nuevo" style={{ display: "inline-block", marginBottom: 12 }}>+ Tipo de reserva nuevo</Link>
      <Ordenable clase="" nombres={["Orden normal", "Orden inverso"]}>
      {(data ?? []).map((t) => (
        <div className="pers" key={t.id}>
          <i className="punto" style={{ background: t.color ?? "var(--ln)" }} />
          <Link href={`/admin/reservas/tipos/${t.id}`} style={{ flex: 1 }}>
            <b style={{ display: "block" }}>{t.nombre}</b>
            <small style={{ color: "var(--gr)" }}>{t.duracion_min} min · {t.plazas_max} {t.plazas_max === 1 ? "plaza" : "plazas"}{t.ubicacion ? ` · ${t.ubicacion}` : ""}</small>
          </Link>
          <details className="mn"><summary aria-label="Opciones">⋮</summary>
            <div>
              <Link href={`/admin/reservas/tipos/${t.id}`}>Editar</Link>
              <form action={duplicarTipo}><input type="hidden" name="id" value={t.id} /><Boton clase="">Duplicar</Boton></form>
              <form action={eliminarTipo}><input type="hidden" name="id" value={t.id} /><Boton clase="" confirma={`¿Eliminar «${t.nombre}»?`}>Eliminar</Boton></form>
            </div>
          </details>
        </div>
      ))}
      </Ordenable>
      <h2>Plazas fijas</h2>
      <form className="tarj" action={guardarRecuperacion}>
        <label className="c">Días para recuperar una clase cancelada a tiempo<input type="number" name="dias" min={0} max={365} defaultValue={Number(plazo?.valor ?? 30)} required /></label>
        <small>Con 0 no se recupera: la clase vuelve a su tarifa.</small>
        <Boton clase="b">Guardar</Boton>
      </form>
    </>
  );
}

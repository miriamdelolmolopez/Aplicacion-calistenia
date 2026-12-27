import { notFound } from "next/navigation";
import { admin } from "@/lib/yo";
import { deTipo } from "@/lib/config-reservas";
import { Atras, Campo } from "../../../../ui";
import { Boton } from "../../../../Cliente";
import AjustesClase from "../../AjustesClase";
import ColorTipo from "../../ColorTipo";
import { guardarTipo } from "../acciones";
import { tiposServicio } from "@/lib/tiposServicio";

export default async function EditarTipo({ params }: { params: Promise<{ id: string }> }) {
  const servicios = await tiposServicio(false);
  const { db } = await admin("Reservas");
  const { id } = await params;
  const nuevo = id === "nuevo";
  const { data: t } = nuevo ? { data: null } : await db.from("tipos_clase").select("*").eq("id", id).maybeSingle();
  if (!nuevo && !t) notFound();
  const g = deTipo(t);
  // Las clases que ya hay, agrupadas por los bonos que comparten.
  const { data: otras } = await db.from("tipos_clase").select("id, nombre, disciplina_id").eq("activo", true).order("orden").order("nombre");
  const grupos = new Map<string, string[]>();
  for (const o of otras ?? []) if (o.id !== id && o.disciplina_id) grupos.set(o.disciplina_id, [...(grupos.get(o.disciplina_id) ?? []), o.nombre as string]);
  const bonos = nuevo ? "" : t?.disciplina_id && grupos.has(t.disciplina_id) ? String(t.disciplina_id) : "propios";
  return (
    <>
      <Atras href="/admin/reservas/tipos" t="Tipos de reserva" />
      <h1>{t?.nombre ?? "Tipo de reserva nuevo"}</h1>
      <form action={guardarTipo} className="tipo-form">
        {!nuevo && <input type="hidden" name="id" value={id} />}
        <Campo n="nombre" t="Nombre" v={t?.nombre} req />
        <Campo n="duracion_min" t="Duración (minutos)" type="number" v={String(t?.duracion_min ?? 60)} min={15} />
        <label className="c">Tipo de servicio<select name="servicio_tipo" defaultValue={t?.servicio_tipo ?? "grupal_presencial"}>{servicios.map((s) => <option key={s.clave} value={s.clave}>{s.nombre}</option>)}</select></label>
        <label className="c">¿Con qué bonos se puede reservar?
          <select name="bonos" defaultValue={bonos} required>
            <option value="">Elige una opción</option>
            {[...grupos].map(([d, nombres]) => <option key={d} value={d}>Con los mismos que {nombres.join(" y ")}</option>)}
            <option value="propios">Con bonos propios, solo para esta clase</option>
          </select>
          <small className="gris">Si es otra clase de pino, elige «los mismos que» las de pino. Con bonos propios, después tienes que ponerla en una tarifa.</small>
        </label>
        <ColorTipo inicial={t?.color ?? ""} />
        <label className="c">Descripción (opcional)<textarea name="descripcion" rows={3} maxLength={600} defaultValue={t?.descripcion ?? ""} /></label>
        <label className="onoff" style={{ margin: "6px 0 10px" }}><input type="checkbox" name="permite_prueba" defaultChecked={nuevo ? true : (t?.plazas_prueba ?? 0) > 0} /><i /> Permite clase gratuita / invitados</label>
        <AjustesClase v={g} g={g} general ubi={t?.ubicacion ?? ""} />
        <Boton clase="b ancho">Guardar</Boton>
      </form>
    </>
  );
}

import Lista from "../page";
import Link from "next/link";
import Ventana from "../../Ventana";
import { notFound } from "next/navigation";
import { admin } from "@/lib/yo";
import { Campo } from "../../../../ui";
import { Boton } from "../../../../Cliente";
import { borrarUbicacion, guardarUbicacion } from "../../acciones";
import Elegir from "../../Elegir";

export default async function Ubicacion({ params }: { params: Promise<{ id: string }> }) {
  const { db, duenaId: yo } = await admin("Equipo");
  const { id } = await params;
  const nueva = id === "nueva";
  const [{ data: c }, { data: miembros }, { data: enlaces }, { data: tipos }] = await Promise.all([
    nueva ? Promise.resolve({ data: null }) : db.from("centros").select("*").eq("id", id).eq("creado_por", yo).maybeSingle(),
    db.from("equipo_miembros").select("id, nombre").eq("creado_por", yo).order("nombre"),
    nueva ? Promise.resolve({ data: [] }) : db.from("centro_miembros").select("miembro_id").eq("centro_id", id),
    db.from("tipos_clase").select("id, nombre").order("nombre"),
  ]);
  if (!nueva && !c) notFound();
  const suyos = new Set((enlaces ?? []).map((e) => e.miembro_id as string));
  const clases = new Set((c?.tipos_clase as string[] | undefined) ?? []);
  const s = (k: string) => (c?.[k] as string | undefined) ?? "";
  return (
    <>
    <Lista />
    <Ventana cerrar="/admin/equipo/ubicaciones" titulo={c ? `Editar ${c.nombre}` : "Ubicación nueva"}>
      <form action={guardarUbicacion} className="tarifa-form">
        {c && <input type="hidden" name="id" value={c.id as string} />}
        <Campo n="nombre" t="Nombre de la ubicación *" v={s("nombre")} req />
        <div className="radios">Tipo
          <label><input type="radio" name="tipo" value="presencial" defaultChecked={s("tipo") !== "online"} /> Presencial / local físico</label>
          <label><input type="radio" name="tipo" value="online" defaultChecked={s("tipo") === "online"} /> Virtual / online</label>
        </div>
        <Campo n="direccion" t="Dirección" v={s("direccion")} />
        <div className="dos"><Campo n="codigo_postal" t="Código postal" v={s("codigo_postal")} /><Campo n="poblacion" t="Ciudad" v={s("poblacion")} /></div>
        <div className="dos"><Campo n="provincia" t="Provincia" v={s("provincia")} /><Campo n="pais" t="País" v={s("pais")} /></div>
        <div className="dos"><Campo n="telefono" t="Teléfono" v={s("telefono")} /><Campo n="email" t="Correo de contacto" type="email" v={s("email")} /></div>
        {c && <label className="onoff"><input type="checkbox" name="activo" defaultChecked={c.activo as boolean} /><i /> Activa</label>}
        <Elegir n="miembros" t="Miembros del equipo" opciones={(miembros ?? []).map((m) => ({ id: m.id as string, nombre: m.nombre as string }))} elegidas={[...suyos]} />
        <Elegir n="tipos_clase" t="Tipos de clase" opciones={(tipos ?? []).map((t) => ({ id: t.id as string, nombre: t.nombre as string }))} elegidas={[...clases]} />
        <div className="botones"><Boton clase="b">Guardar</Boton><Link className="b x" href="/admin/equipo/ubicaciones" scroll={false}>Cancelar</Link></div>
      </form>
      {c && <form action={borrarUbicacion} style={{ marginTop: 10 }}><input type="hidden" name="id" value={c.id as string} /><Boton clase="b x ancho" confirma="¿Eliminar esta ubicación? Los clientes que la tenían se quedan sin ella.">Eliminar</Boton></form>}
    </Ventana>
    </>
  );
}

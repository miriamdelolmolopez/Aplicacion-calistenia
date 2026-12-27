import { notFound } from "next/navigation";
import { admin } from "@/lib/yo";
import { Atras } from "../../../../ui";
import { Boton } from "../../../../Cliente";
import { guardarFija } from "../../acciones";
import { FIJAS } from "../../fijas";

export default async function Fija({ params }: PageProps<"/admin/automatizaciones/fija/[clave]">) {
  const { db } = await admin("Automatizaciones");
  const { clave } = await params;
  const f = FIJAS[clave];
  if (!f) notFound();
  const { data: a } = await db.from("automatizaciones").select("*").eq("clave", clave).maybeSingle();
  if (!a) notFound();
  return (
    <>
      <Atras href="/admin/automatizaciones" t="Automatizaciones" />
      <h1>{f.nombre}</h1>
      <p><small>{f.descripcion}</small></p>
      <form action={guardarFija}>
        <input type="hidden" name="fija" value={clave} />
        <label className="onoff"><input type="checkbox" name="activa" defaultChecked={!!a.activa} /><i aria-hidden="true" />Activa</label>
        <h2>Disparador</h2>
        <div className="tarj">
          <b style={{ display: "block" }}>{f.disparador}</b>
          <small>{f.cadaVez ? "Cada vez que ocurre" : "Una sola vez"}. Este no se puede cambiar.</small>
          {f.dias && <label className="c" style={{ marginTop: 8 }}>{f.dias}<input type="number" name="dias" min={1} max={60} defaultValue={a.dias as number} /></label>}
        </div>
        <h2>Consecuencia</h2>
        <div className="tarj">
          <label className="check"><input type="checkbox" name="canal_app" defaultChecked={a.canal_app !== false} />Aviso en la app y en el móvil</label>
          <label className="check"><input type="checkbox" name="canal_correo" defaultChecked={a.canal_correo !== false} />Correo</label>
          <label className="c">Título<input name="asunto" maxLength={150} defaultValue={a.asunto_es as string} required /></label>
          <label className="c">Texto<textarea name="mensaje" rows={8} maxLength={4000} defaultValue={a.mensaje_es as string} required /></label>
        </div>
        <Boton clase="b ancho">Guardar</Boton>
      </form>
    </>
  );
}

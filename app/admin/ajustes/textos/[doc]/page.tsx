import { notFound } from "next/navigation";
import { anotar } from "@/lib/historial";
import { admin } from "@/lib/yo";
import { volver, texto } from "@/lib/volver";
import { Atras } from "../../../../ui";
import { Boton } from "../../../../Cliente";

async function guardar(f: FormData) {
  "use server";
  const { db } = await admin();
  const doc = texto(f, "doc", 80);
  const { data: actual } = await db.from("documentos_legales").select("clave").eq("clave", doc).maybeSingle();
  if (!actual) notFound();
  const vuelta = `/admin/ajustes/textos/${doc}`;
  const nombre = texto(f, "nombre", 120);
  const contenido = String(f.get("contenido") ?? "").replace(/\r\n/g, "\n").trim();
  if (nombre.length < 2) volver(vuelta, "Ponle un nombre");
  if (contenido && (contenido.length < 50 || contenido.length > 200000)) volver(vuelta, "El texto es demasiado corto o demasiado largo");
  const { data: vigente } = await db.from("textos_legales").select("id, contenido").eq("documento", doc).eq("vigente", true).maybeSingle();
  const activo = f.has("activo");
  if (activo && !contenido) volver(vuelta, "Para activarlo tiene que tener texto");

  let error = (await db.from("documentos_legales").update({ nombre, activo, firmar: f.has("firmar") }).eq("clave", doc)).error;
  const cambiado = !!contenido && contenido !== (vigente?.contenido as string | undefined)?.trim();
  const errata = f.get("modo") === "errata" && !!vigente;
  if (!error && cambiado && errata) error = (await db.from("textos_legales").update({ contenido: contenido + "\n" }).eq("id", vigente!.id)).error;
  if (!error && cambiado && !errata) {
    const version = new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-");
    if (vigente) await db.from("textos_legales").update({ vigente: false }).eq("id", vigente.id);
    error = (await db.from("textos_legales").insert({ documento: doc, version, contenido: contenido + "\n", vigente: true })).error;
    if (error && vigente) await db.from("textos_legales").update({ vigente: true }).eq("id", vigente.id);
  }
  await anotar("Cambió un texto legal", { detalle: nombre, si: !error });
  volver(vuelta, error ? "No se ha podido guardar" : cambiado && !errata && activo && f.has("firmar") ? "Guardado: tendrán que aceptarlo" : "Guardado");
}

export default async function Texto({ params }: PageProps<"/admin/ajustes/textos/[doc]">) {
  const { db } = await admin();
  const { doc } = await params;
  const [{ data: d }, { data }] = await Promise.all([
    db.from("documentos_legales").select("nombre, activo, firmar").eq("clave", doc).maybeSingle(),
    db.from("textos_legales").select("contenido, version").eq("documento", doc).eq("vigente", true).maybeSingle(),
  ]);
  if (!d) notFound();
  return (
    <>
      <Atras href="/admin/ajustes/textos" t="Textos legales" />
      <h1>{d.nombre}</h1>
      <p><small>{data ? `Versión ${data.version}` : "Sin texto todavía"}{d.activo && data && <> · <a className="atras" href={`/legal/${doc}`} target="_blank">Ver cómo queda</a></>}</small></p>
      <form action={guardar} key={`${data?.version}-${d.activo}-${d.firmar}`}>
        <input type="hidden" name="doc" value={doc} />
        <label className="c">Nombre<input name="nombre" required defaultValue={d.nombre as string} maxLength={120} /></label>
        <label className="check"><input type="checkbox" name="activo" defaultChecked={d.activo as boolean} /><span>Activo (se ve en CalisCoach)</span></label>
        <label className="check"><input type="checkbox" name="firmar" defaultChecked={d.firmar as boolean} /><span>Hay que aceptarlo</span></label>
        <label className="c">Texto<textarea name="contenido" rows={16} defaultValue={data?.contenido ?? ""} placeholder={"## Título de un apartado\nEl texto del apartado…\n\n- Un punto de una lista"} /></label>
        <Boton clase="b ancho" name="modo" value="nueva">Guardar</Boton>
        <p><small>Si has cambiado el texto, cada persona tendrá que volver a aceptarlo.</small></p>
        {data && <Boton clase="atras" name="modo" value="errata" confirma="¿Guardar sin pedir que lo acepten otra vez? Úsalo solo para erratas.">Solo he corregido una errata (no volver a pedir aceptación)</Boton>}
      </form>
    </>
  );
}

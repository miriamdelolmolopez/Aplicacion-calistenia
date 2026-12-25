import { admin } from "@/lib/yo";
import { anotar } from "@/lib/historial";
import { volver, texto } from "@/lib/volver";
import { Atras, Fila, Lista } from "../../../ui";
import { Boton } from "../../../Cliente";

async function crear(f: FormData) {
  "use server";
  const { db } = await admin();
  const nombre = texto(f, "nombre", 120);
  if (nombre.length < 2) volver("/admin/ajustes/textos", "Ponle un nombre");
  const base = nombre.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "texto";
  const { data: ya } = await db.from("documentos_legales").select("clave").eq("clave", base).maybeSingle();
  const clave = ya || base.length < 2 ? `${base}-${Date.now().toString(36)}` : base;
  // Nace desactivado: nadie lo ve hasta que tenga texto y lo actives.
  const { error } = await db.from("documentos_legales").insert({ clave, nombre, activo: false, firmar: f.has("firmar") });
  await anotar("Creó un texto legal", { detalle: nombre, si: !error });
  if (error) volver("/admin/ajustes/textos", "No se ha podido crear");
  volver(`/admin/ajustes/textos/${clave}`, "Creado: escribe el texto y actívalo");
}

export default async function Textos() {
  const { db } = await admin();
  const [{ data: docs }, { data: publicados }] = await Promise.all([
    db.from("documentos_legales").select("clave, nombre, activo, firmar").order("orden").order("creado_en"),
    db.from("textos_legales").select("documento").eq("vigente", true),
  ]);
  const conTexto = new Set((publicados ?? []).map((x) => x.documento));
  return (
    <>
      <Atras href="/admin/perfil" t="Mi perfil" />
      <h1>Textos legales</h1>
      <details className="capsula">
        <summary>+ Nuevo texto legal</summary>
        <form action={crear}>
          <label className="c">Nombre<input name="nombre" required minLength={2} maxLength={120} placeholder="Ej. Consentimiento de salud" /></label>
          <label className="check"><input type="checkbox" name="firmar" defaultChecked /><span>Hay que aceptarlo</span></label>
          <Boton clase="b ancho">Crear</Boton>
        </form>
      </details>
      <Lista>
        {(docs ?? []).map((d) => (
          <Fila key={d.clave} t={d.nombre} s={`${d.firmar ? "Hay que aceptarlo" : "Solo informativo"}${conTexto.has(d.clave) ? "" : " · sin texto todavía"}`} href={`/admin/ajustes/textos/${d.clave}`}
            d={<span className={d.activo ? "pill ok" : "pill n"}>{d.activo ? "Activo" : "Desactivado"}</span>} />
        ))}
      </Lista>
    </>
  );
}

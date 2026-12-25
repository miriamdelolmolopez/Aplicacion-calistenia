import { notFound, redirect } from "next/navigation";
import { exigirDuenoDe, admin } from "@/lib/yo";
import { listaClientes } from "@/lib/clientes";
import { Atras } from "../../../ui";
import { Boton } from "../../../Cliente";
import { catalogo, cargarPrograma, etiquetasConocidas } from "../datos";
import { publicar } from "../acciones";
import EditorPrograma from "../EditorPrograma";

export default async function Rutina({ params }: { params: Promise<{ id: string }> }) {
  const q = await admin("Entrenamiento");
  const { db } = q;
  const { id } = await params;
  await exigirDuenoDe(q, "rutinas", id);
  const c = await cargarPrograma(db, id);
  if (!c) notFound();
  if (c.rutina.clase === "entrenamiento") redirect(`/admin/entreno/sesion/${id}`);
  const [cat, etq, clientes] = await Promise.all([catalogo(db), etiquetasConocidas(db), c.rutina.user_id ? listaClientes() : Promise.resolve([])]);
  const dueno = clientes.find((x) => x.id === c.rutina.user_id);
  const oculto = <input type="hidden" name="rutina" value={id} />;
  return (
    <EditorPrograma modo="rutina" rutinaId={id} inicial={c.programa} catalogo={cat} etiquetas={etq}
      encabezado={<>
        <Atras href={dueno ? `/admin/clientes/${dueno.id}?v=entrenos` : "/admin/entreno"} />
        {dueno && (
          <div className="ed-dueno">
            <span>Para <b>{dueno.nombreCompleto}</b> · <span className={"pill " + (c.rutina.estado === "publicada" ? "ok" : "n")}>{c.rutina.estado === "publicada" ? "La ve" : "Todavía no la ve"}</span></span>
            <form action={publicar}>{oculto}{c.rutina.estado === "publicada" ? <><input type="hidden" name="quitar" value="1" /><Boton clase="b s">Ocultar para editar</Boton></> : <Boton clase="b">Publicar para que la vea</Boton>}</form>
          </div>
        )}
      </>} />
  );
}

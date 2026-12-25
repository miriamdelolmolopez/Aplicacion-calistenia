import { notFound, redirect } from "next/navigation";
import { exigirDuenoDe, admin } from "@/lib/yo";
import { Atras } from "../../../../ui";
import { catalogo, cargarPrograma, etiquetasConocidas } from "../../datos";
import EditorPrograma from "../../EditorPrograma";

export default async function SesionBiblioteca({ params }: { params: Promise<{ id: string }> }) {
  const q = await admin("Entrenamiento");
  const { db } = q;
  const { id } = await params;
  await exigirDuenoDe(q, "rutinas", id);
  const c = await cargarPrograma(db, id);
  if (!c) notFound();
  if (c.rutina.clase !== "entrenamiento") redirect(`/admin/entreno/${id}`);
  const [cat, etq] = await Promise.all([catalogo(db), etiquetasConocidas(db)]);
  return <EditorPrograma modo="sesion" rutinaId={id} inicial={c.programa} catalogo={cat} etiquetas={etq} encabezado={<Atras href="/admin/entreno?v=sesiones" t="Sesiones" />} />;
}

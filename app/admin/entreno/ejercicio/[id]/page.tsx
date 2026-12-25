import { notFound } from "next/navigation";
import { admin } from "@/lib/yo";
import { unPrincipal } from "@/lib/ejercicios";
import { Atras } from "../../../../ui";
import Editor from "./Editor";

export default async function Ejercicio({ params }: PageProps<"/admin/entreno/ejercicio/[id]">) {
  const { db } = await admin("Entrenamiento");
  const { id } = await params;
  const nuevo = id === "nuevo";
  const [{ data: e }, { data: etiquetas }, { data: materiales }] = await Promise.all([
    nuevo ? Promise.resolve({ data: null }) : db.from("ejercicios").select("nombre, tipo, dificultad, descripcion, video_url, etiquetas, ejercicio_musculos(musculo, rol), ejercicio_materiales(materiales(nombre))").eq("id", id).maybeSingle(),
    db.from("etiquetas_ejercicio").select("nombre").order("nombre"),
    db.from("materiales").select("nombre").order("nombre"),
  ]);
  if (!nuevo && !e) notFound();
  const x = e as unknown as { nombre: string; tipo: string; dificultad: string | null; descripcion: string | null; video_url: string | null; etiquetas: string[] | null; ejercicio_musculos: { musculo: string; rol: string }[]; ejercicio_materiales: { materiales: { nombre: string } | null }[] } | null;
  return (
    <>
      <Atras href="/admin/entreno?v=ejercicios" />
      <Editor id={nuevo ? null : id} etiquetas={(etiquetas ?? []).map((t) => t.nombre)} materiales={(materiales ?? []).map((t) => t.nombre)}
        e={{ nombre: x?.nombre ?? "", tipo: x?.tipo ?? "repeticiones", dificultad: x?.dificultad ?? "", descripcion: x?.descripcion ?? "", video: x?.video_url ?? "",
          etiquetas: x?.etiquetas ?? [], materiales: (x?.ejercicio_materiales ?? []).flatMap((m) => m.materiales?.nombre ?? []), musculos: unPrincipal(x?.ejercicio_musculos ?? []).map((m) => m.musculo) }} />
    </>
  );
}

import { notFound } from "next/navigation";
import { admin } from "@/lib/yo";
import type { Regla } from "@/lib/reglasCatalogo";
import { Atras } from "../../../ui";
import { Boton } from "../../../Cliente";
import { borrarRegla } from "../acciones";
import Editor from "./Editor";

export default async function Pagina({ params }: PageProps<"/admin/automatizaciones/[id]">) {
  const { db } = await admin("Automatizaciones");
  const { id } = await params;
  const nueva = id === "nueva";
  if (!nueva && !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [{ data }, { data: tarifas }] = await Promise.all([
    nueva ? Promise.resolve({ data: null }) : db.from("reglas_automaticas").select("*").eq("id", id).maybeSingle(),
    db.from("tipos_bono").select("id, nombre").eq("activo", true).not("nombre", "like", "Regalo%").order("nombre"),
  ]);
  if (!nueva && !data) notFound();
  return (
    <>
      <Atras href="/admin/automatizaciones" t="Automatizaciones" />
      <h1>{nueva ? "Automatización nueva" : "Editar automatización"}</h1>
      <Editor regla={(data as Regla | null) ?? null} tarifas={(tarifas ?? []) as { id: string; nombre: string }[]} />
      {!nueva && <form action={borrarRegla} style={{ marginTop: 20 }}><input type="hidden" name="id" value={id} /><Boton clase="b rojo" confirma="¿Borrar esta automatización? También se borra su historial.">Borrar</Boton></form>}
    </>
  );
}

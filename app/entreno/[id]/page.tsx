import { notFound } from "next/navigation";
import { yo } from "@/lib/yo";
import { createAdminClient } from "@/lib/supabase/admin";
import { diaLargo } from "@/lib/dia";
import { videosDe } from "@/lib/videosEjercicio";
import type { Serie } from "@/lib/entreno-datos";
import type { Serie as SerieDetalle } from "@/lib/programa";
import EntrenoHecho from "@/lib/EntrenoHecho";
import { Atras } from "../../ui";
import Correr, { Valorar } from "./Correr";

export default async function Entreno({ params }: PageProps<"/entreno/[id]">) {
  const q = await yo();
  const { id } = await params;
  const db = createAdminClient();
  const { data: e } = await db.from("entrenos").select("id, user_id, nombre_sesion, estado, empezado_en, terminado_en, duracion_seg, resumen").eq("id", id).maybeSingle();
  if (!e || e.user_id !== q.id || e.estado === "descartado") notFound();
  const { data } = await db.from("entreno_series").select("*").eq("entreno_id", id).order("orden_ejercicio").order("numero");
  const series = (data ?? []) as Serie[];
  if (e.estado === "en_curso") {
    const ids = [...new Set(series.map((s) => s.ejercicio_id).filter(Boolean))] as string[];
    const { data: ejs } = await db.from("ejercicios").select("id, video_url, videos").in("id", ids);
    const videos = Object.fromEntries((ejs ?? []).flatMap((x) => (videosDe(x)[0] ? [[x.id, videosDe(x)[0].url]] : [])));
    // Lo que ha puesto Miriam para cada serie.
    const items = [...new Set(series.map((x) => x.item_id).filter(Boolean))] as string[];
    const { data: filas } = await db.from("rutina_items").select("id, series_detalle, ejercicio_id, video_url").in("id", items);
    // Si en la rutina se puso otro vídeo para ese ejercicio, manda ese.
    for (const x of filas ?? []) if (x.video_url) videos[x.ejercicio_id as string] = x.video_url as string;
    const detalle = Object.fromEntries((filas ?? []).map((x) => [x.id, (x.series_detalle ?? []) as SerieDetalle[]]));
    return <Correr id={id} nombre={e.nombre_sesion} empezado={e.empezado_en} series={series} videos={videos} detalle={detalle} en={q.en} />;
  }
  const resumen = e.resumen as { valoracion?: string; esfuerzo?: number } | null;
  // Recién terminado y sin valorar: antes de seguir hay que contar cómo ha ido.
  // eslint-disable-next-line react-hooks/purity
  if (!resumen?.valoracion && Date.now() - Date.parse(e.terminado_en) < 864e5) return <Valorar id={id} en={q.en} duracion={e.duracion_seg ?? 0} />;
  return (
    <>
      <Atras href="/rutina?v=historial" t={q.t("Historial", "History")} />
      <h1>{e.nombre_sesion}</h1>
      <small>{diaLargo(e.empezado_en, q.en)} · {Math.round((e.duracion_seg ?? 0) / 60)} min</small>
      <EntrenoHecho series={series} resumen={resumen} en={q.en} />
    </>
  );
}

import { notFound } from "next/navigation";
import { yo } from "@/lib/yo";
import { createAdminClient } from "@/lib/supabase/admin";
import { seriesDe, type Serie as SerieDetalle } from "@/lib/programa";
import { medidaDe } from "@/lib/entreno-datos";
import { videosDe } from "@/lib/videosEjercicio";
import { Atras } from "../../ui";
import { Boton } from "../../Cliente";
import VideoEjercicio from "../../VideoEjercicio";
import MapaCorporal from "../../MapaCorporal";
import { unPrincipal } from "@/lib/ejercicios";
import { empezar } from "../acciones";

export default async function VistaPrevia({ params }: PageProps<"/rutina/[id]">) {
  const q = await yo();
  const { t } = q;
  const { id } = await params;
  const db = createAdminClient();
  const { data: s } = await db.from("rutina_sesiones")
    .select("id, nombre, nota, rutinas!inner(user_id, estado), rutina_items(id, orden, series, reps_min, reps_max, segundos_min, segundos_max, distancia_m, peso_kg, descanso_seg, nota, series_detalle, video_url, ejercicios(id, nombre, nombre_en, tipo, video_url, videos, ejercicio_musculos(musculo, rol)))")
    .eq("id", id).maybeSingle();
  const rutina = s?.rutinas as unknown as { user_id: string; estado: string } | undefined;
  if (!s || rutina?.user_id !== q.id || rutina.estado !== "publicada") notFound();
  type Item = { id: string; orden: number; series: number; reps_min: number | null; reps_max: number | null; segundos_min: number | null; segundos_max: number | null; distancia_m: number | null; peso_kg: number | null; descanso_seg: number; series_detalle: SerieDetalle[] | null; video_url: string | null; nota: string | null; ejercicios: { id: string; nombre: string; nombre_en: string | null; tipo: string; video_url: string | null; videos: unknown; ejercicio_musculos: { musculo: string; rol: string }[] } };
  const items = (s.rutina_items as unknown as Item[]).sort((a, b) => a.orden - b.orden);
  // Mapa de calor: cuánto trabaja cada músculo en toda la sesión.
  const calor: Record<string, number> = {};
  for (const i of items) for (const m of unPrincipal(i.ejercicios.ejercicio_musculos ?? [])) calor[m.musculo] = (calor[m.musculo] ?? 0) + (m.rol === "principal" ? i.series : i.series / 2);
  const tope = Math.max(1, ...Object.values(calor));
  return (
    <form action={empezar}>
      <input type="hidden" name="sesion" value={s.id} />
      <Atras href="/rutina" t={t("Volver", "Back")} />
      <h1>{s.nombre}</h1>
      {Object.keys(calor).length > 0 && <div className="mapa-rutina"><MapaCorporal intensidades={Object.fromEntries(Object.entries(calor).map(([k, v]) => [k, Math.max(1, (v / tope) * 5)]))} etiquetas={{ frente: t("Frente", "Front"), espalda: t("Espalda", "Back") }} /></div>}
      {items.map((i) => {
        const e = i.ejercicios;
        const m = medidaDe(e.tipo);
        const series = i.series_detalle?.length === i.series ? i.series_detalle : seriesDe(i);
        const conKg = m === "reps" || series.some((x) => x.peso);
        const conAsistencia = series.some((x) => x.asistencia);
        const video = i.video_url || videosDe(e)[0]?.url;
        return (
          <div className="tarj" key={i.id}>
            <b>{e.nombre}</b>
            {i.nota && <p><small>{i.nota}</small></p>}
            <table>
              <thead><tr><th>{t("Serie", "Set")}</th><th>{m === "reps" ? t("Repeticiones", "Reps") : m === "segundos" ? t("Tiempo (s)", "Time (s)") : t("Metros", "Metres")}</th>{conKg && <th>Kg</th>}{conAsistencia && <th>{t("Asist. kg", "Assist kg")}</th>}<th>{t("Descanso", "Rest")}</th></tr></thead>
              <tbody>{series.map((x, n) => (
                <tr key={n}><td>{n + 1}</td><td>{(m === "reps" ? x.reps : m === "segundos" ? x.tiempo : x.distancia) || "—"}</td>{conKg && <td>{x.peso || t("Libre", "Free")}</td>}{conAsistencia && <td>{x.asistencia || "—"}</td>}<td>{x.resto ?? i.descanso_seg} s</td></tr>
              ))}</tbody>
            </table>
            {video && <details><summary>{t("Ver vídeo", "Watch video")}</summary><VideoEjercicio url={video} titulo={e.nombre} /></details>}
          </div>
        );
      })}
      <div style={{ height: 50 }} />
      {items.length > 0 && <div className="pie"><Boton clase="b ancho">{t("Iniciar", "Start")}</Boton></div>}
    </form>
  );
}

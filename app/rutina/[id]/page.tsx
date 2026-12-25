import { notFound } from "next/navigation";
import { yo } from "@/lib/yo";
import { createAdminClient } from "@/lib/supabase/admin";
import { medidaDe, rango } from "@/lib/entreno-datos";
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
    .select("id, nombre, nota, rutinas!inner(user_id, estado), rutina_items(id, orden, series, reps_min, reps_max, segundos_min, segundos_max, distancia_m, peso_kg, descanso_seg, nota, series_detalle, ejercicios(id, nombre, nombre_en, tipo, video_url, videos, ejercicio_musculos(musculo, rol)))")
    .eq("id", id).maybeSingle();
  const rutina = s?.rutinas as unknown as { user_id: string; estado: string } | undefined;
  if (!s || rutina?.user_id !== q.id || rutina.estado !== "publicada") notFound();
  type Item = { id: string; orden: number; series: number; reps_min: number | null; reps_max: number | null; segundos_min: number | null; segundos_max: number | null; distancia_m: number | null; peso_kg: number | null; descanso_seg: number; nota: string | null; ejercicios: { id: string; nombre: string; nombre_en: string | null; tipo: string; video_url: string | null; videos: unknown; ejercicio_musculos: { musculo: string; rol: string }[] } };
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
      {Object.keys(calor).length > 0 && <MapaCorporal intensidades={Object.fromEntries(Object.entries(calor).map(([k, v]) => [k, Math.max(1, (v / tope) * 5)]))} etiquetas={{ frente: t("Frente", "Front"), espalda: t("Espalda", "Back") }} />}
      {items.map((i) => {
        const e = i.ejercicios;
        const m = medidaDe(e.tipo);
        const obj = m === "reps" ? rango(i.reps_min, i.reps_max) : m === "segundos" ? rango(i.segundos_min, i.segundos_max) : String(i.distancia_m ?? "");
        const video = videosDe(e)[0]?.url;
        return (
          <div className="tarj" key={i.id}>
            <b>{e.nombre}</b>
            {i.nota && <p><small>{i.nota}</small></p>}
            <div className="linea">
              <select className="in" name={`m:${e.id}`} defaultValue={m} aria-label={t("Tipo", "Type")}><option value="reps">{t("Reps", "Reps")}</option><option value="segundos">{t("Tiempo", "Time")}</option><option value="distancia">{t("Metros", "Metres")}</option></select>
              <select className="in" name={`x:${e.id}`} defaultValue="peso" aria-label={t("Peso o asistencia", "Weight or assistance")}><option value="peso">{t("Con kg", "Weight")}</option><option value="asistencia">{t("Asistido", "Assisted")}</option><option value="nada">{t("Sin kg", "No kg")}</option></select>
              <select className="in" name={`d:${e.id}`} defaultValue={i.descanso_seg} aria-label={t("Descanso", "Rest")}>{[...new Set([0, 30, 45, 60, 90, 120, 180, i.descanso_seg])].sort((a, b) => a - b).map((d) => <option key={d} value={d}>{t("Pausa", "Rest")} {d} s</option>)}</select>
            </div>
            <table>
              <thead><tr><th>{t("Serie", "Set")}</th><th>{t("Objetivo", "Target")}</th><th>Kg</th></tr></thead>
              <tbody>{Array.from({ length: i.series }, (_, n) => <tr key={n}><td>{n + 1}</td><td>{obj || "—"}</td><td>{i.peso_kg ?? t("Libre", "Free")}</td></tr>)}</tbody>
            </table>
            {video && <details><summary>▶ {t("Ver vídeo", "Watch video")}</summary><VideoEjercicio url={video} titulo={e.nombre} /></details>}
          </div>
        );
      })}
      <div style={{ height: 50 }} />
      {items.length > 0 && <div className="pie"><Boton clase="b ancho">{t("Iniciar", "Start")}</Boton></div>}
    </form>
  );
}

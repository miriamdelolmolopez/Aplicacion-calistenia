import { redirect } from "next/navigation";
import { yo } from "@/lib/yo";
import { aviso } from "@/lib/acceso";
import { createAdminClient } from "@/lib/supabase/admin";
import Link from "next/link";
import { clave, diaLargo, hoy } from "@/lib/dia";
import { VALORACIONES } from "@/lib/valoraciones";
import { Fila, Lista, Pestanas } from "../ui";
import { Boton } from "../Cliente";
import { guardarDias } from "./acciones";
import { onlinePendienteDePago } from "@/lib/pendientePago";

export default async function Entreno({ searchParams }: PageProps<"/rutina">) {
  const q = await yo();
  const { t } = q;
  const sp = await searchParams;
  const historial = sp.v === "historial";
  const calendario = historial && sp.ver === "calendario";
  if (!q.online) redirect("/inicio");
  if (q.planOnline === "bloqueado") return <><h1>{t("Entreno", "Training")}</h1><p className="nota-acceso">{aviso(q.planOnline, q.en)}</p></>;
  const db = createAdminClient();
  const [{ data: rutinas }, { data: entrenos }, { data: perfil }, sinPagar] = await Promise.all([
    db.from("rutinas").select("id, nombre, rutina_sesiones(id, nombre, orden, archivada, rutina_items(id))").eq("user_id", q.id).eq("estado", "publicada").order("publicada_en", { ascending: false }),
    db.from("entrenos").select("id, nombre_sesion, estado, empezado_en, terminado_en, duracion_seg, resumen").eq("user_id", q.id).in("estado", ["en_curso", "terminado"]).order("empezado_en", { ascending: false }).limit(100),
    db.from("profiles").select("dias_entreno").eq("id", q.id).maybeSingle(),
    onlinePendienteDePago(q.id),
  ]);
  const misDias = new Set((perfil?.dias_entreno as number[] | null) ?? []);
  // Un entreno recién terminado hay que valorarlo antes de seguir.
  // eslint-disable-next-line react-hooks/purity
  const sinValorar = entrenos?.find((e) => e.estado === "terminado" && !(e.resumen as { valoracion?: string } | null)?.valoracion && Date.now() - Date.parse(e.terminado_en) < 864e5);
  if (sinValorar) redirect(`/entreno/${sinValorar.id}`);
  const abierto = entrenos?.find((e) => e.estado === "en_curso");
  const hechos = (entrenos ?? []).filter((e) => e.estado === "terminado");
  const fila = (e: (typeof hechos)[number]) => {
    const r = (e.resumen ?? {}) as { valoracion?: string; esfuerzo?: number };
    return <Fila key={e.id} href={`/entreno/${e.id}`} t={e.nombre_sesion} s={`${diaLargo(e.empezado_en, q.en)} · ${Math.round((e.duracion_seg ?? 0) / 60)} min`} d={<small>{VALORACIONES.find((v) => v.valor === r.valoracion)?.cara} {r.esfuerzo ? `${r.esfuerzo}/10` : ""}</small>} />;
  };

  // Vista de calendario: los días con entreno salen marcados y al tocarlos se ven los de ese día.
  const mes = typeof sp.mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.mes) ? sp.mes : hoy().slice(0, 7);
  const dia = typeof sp.dia === "string" && sp.dia.startsWith(mes) ? sp.dia : "";
  const delMes = hechos.filter((e) => clave(e.empezado_en).startsWith(mes));
  const conEntreno = new Set(delMes.map((e) => clave(e.empezado_en)));
  const [a, m] = mes.split("-").map(Number);
  const hueco = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7;
  const cal = "/rutina?v=historial&ver=calendario";
  const otro = (n: number) => `${cal}&mes=${new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7)}`;

  return (
    <>
      <h1>{t("Entreno", "Training")}</h1>
      {aviso(q.planOnline, q.en) && <p className="nota-acceso">{aviso(q.planOnline, q.en)}</p>}
      {sinPagar && <p className="nota-acceso">{t("Tu tarifa online está pendiente de pago. En cuanto se confirme, podrás empezar los entrenamientos.", "Your online plan is awaiting payment. You can start your workouts as soon as it is confirmed.")}</p>}
      <Pestanas actual={historial ? "h" : "m"} items={[["m", t("Mis entrenamientos", "My workouts"), "/rutina"], ["h", t("Historial", "History"), "/rutina?v=historial"]]} />
      {abierto && <Lista><Fila t={t("Tienes un entreno a medias", "Workout in progress")} s={abierto.nombre_sesion} href={`/entreno/${abierto.id}`} /></Lista>}
      {historial && (
        <div className="selector">
          <Link href="/rutina?v=historial" aria-current={!calendario ? "true" : undefined}>{t("Lista", "List")}</Link>
          <Link href={cal} aria-current={calendario ? "true" : undefined}>{t("Calendario", "Calendar")}</Link>
        </div>
      )}
      {calendario ? (
        <>
          <div className="flechas">
            <Link href={otro(-1)} aria-label={t("Mes anterior", "Previous month")}>‹</Link>
            <b>{new Intl.DateTimeFormat(q.en ? "en-GB" : "es-ES", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(a, m - 1, 15)))}</b>
            <Link href={otro(1)} aria-label={t("Mes siguiente", "Next month")}>›</Link>
          </div>
          <div className="mes">
            {(q.en ? "MTWTFSS" : "LMXJVSD").split("").map((l, i) => <span className="h" key={i}>{l}</span>)}
            {Array.from({ length: hueco }, (_, i) => <span key={"h" + i} />)}
            {Array.from({ length: new Date(Date.UTC(a, m, 0)).getUTCDate() }, (_, i) => {
              const d = `${mes}-${String(i + 1).padStart(2, "0")}`;
              return conEntreno.has(d) ? <Link key={d} className={d === dia ? "si sel" : "si"} href={`${cal}&mes=${mes}&dia=${d}`} scroll={false}>{i + 1}</Link> : <span key={d}>{i + 1}</span>;
            })}
          </div>
          {dia ? <Lista>{delMes.filter((e) => clave(e.empezado_en) === dia).map(fila)}</Lista> : <p className="centro"><small>{delMes.length ? t("Pulsa un día marcado para ver su entreno", "Tap a marked day to see its workout") : t("Sin entrenos este mes", "No workouts this month")}</small></p>}
        </>
      ) : historial ? (
        <Lista vacio={t("Todavía no has terminado ningún entreno", "No workouts yet")}>{hechos.map(fila)}</Lista>
      ) : (
        <>
        <form action={guardarDias} className="tarj">
          <b>{t("Qué días quieres entrenar", "Which days you want to train")}</b>
          <div className="dias-entreno">
            {(q.en ? "MTWTFSS" : "LMXJVSD").split("").map((l, i) => <label key={i}><input type="checkbox" name="dia" value={i + 1} defaultChecked={misDias.has(i + 1)} /><span>{l}</span></label>)}
          </div>
          <p><small className="gris">{t("Esos días te avisaremos por la mañana de que toca entrenar.", "On those days we will remind you in the morning.")}</small></p>
          <Boton clase="b s">{t("Guardar", "Save")}</Boton>
        </form>
        {(rutinas?.length ? rutinas : [null]).map((r) =>
          r === null ? <Lista key="x" vacio={t("Todavía no tienes rutina", "No routine yet")} /> : (
            <div key={r.id}>
              <h2>{r.nombre}</h2>
              <Lista>
                {r.rutina_sesiones.filter((s) => !s.archivada).sort((a, b) => a.orden - b.orden).map((s) => <Fila key={s.id} t={s.nombre} s={`${s.rutina_items.length} ${t("ejercicios", "exercises")}`} href={`/rutina/${s.id}`} />)}
              </Lista>
            </div>
          ),
        )}
        </>
      )}
    </>
  );
}

import { medidaDe, porEjercicio, type Medida, type Serie } from "@/lib/entreno-datos";
import { VALORACIONES } from "@/lib/valoraciones";
import BotonGrafica from "@/app/BotonGrafica";
import type { EjercicioHecho } from "@/app/admin/clientes/[id]/resumenEntrenos";

// Un entreno terminado, con las marcas registradas. Lo ven la persona y su entrenadora.
export default function EntrenoHecho({ series, resumen, en, graficas }: { series: Serie[]; resumen: { valoracion?: string; esfuerzo?: number } | null; en?: boolean; graficas?: EjercicioHecho[] }) {
  const t = (es: string, ing: string) => (en ? ing : es);
  const v = VALORACIONES.find((x) => x.valor === resumen?.valoracion);
  return (
    <>
      {v && <p>{v.cara} {en ? v.en : v.es} · {t("esfuerzo", "effort")} {resumen?.esfuerzo}/10</p>}
      {porEjercicio(series).map((g) => {
        const hechas = g.filter((s) => s.completada);
        const m: Medida = hechas.some((s) => s.segundos) && !hechas.some((s) => s.reps) ? "segundos" : hechas.some((s) => s.distancia_m) && !hechas.some((s) => s.reps) ? "distancia" : medidaDe(g[0].tipo);
        return (
          <div className={"tarj" + (graficas?.some((e) => e.nombre === g[0].nombre_ejercicio) ? " con-graf" : "")} key={g[0].id}>
            <b>{g[0].nombre_ejercicio}</b>
            {graficas?.filter((e) => e.nombre === g[0].nombre_ejercicio).map((e) => <BotonGrafica key={e.nombre} ejercicio={e} />)}
            <table>
              <thead><tr><th>{t("Serie", "Set")}</th><th>{m === "reps" ? "Reps" : m === "segundos" ? t("Segundos", "Seconds") : t("Metros", "Metres")}</th><th>{g.some((s) => s.detalle === "asistencia") ? t("Asist. kg", "Assist kg") : "Kg"}</th></tr></thead>
              <tbody>{g.map((s) => <tr key={s.id}><td>{s.numero}</td><td>{s.completada ? ((m === "reps" ? s.reps : m === "segundos" ? s.segundos : s.distancia_m) ?? "✓") : t("No hecha", "Skipped")}</td><td>{s.completada ? (s.peso_kg ?? t("Libre", "Free")) : ""}</td></tr>)}</tbody>
            </table>
          </div>
        );
      })}
    </>
  );
}

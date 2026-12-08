import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import BarraSuperior from "../BarraSuperior";
import styles from "../formularios.module.css";
import FilaAsistente from "./FilaAsistente";
import e from "./entrenador.module.css";

export const metadata = { title: "Mis clases · CalisCoach" };

const ZONA = "Europe/Madrid";
const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-ES", { timeZone: ZONA, hour: "2-digit", minute: "2-digit" });
const diaLargo = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long" });
const corto = (nombre: string | null, apellidos: string | null) => [nombre, apellidos ? `${apellidos.charAt(0)}.` : ""].filter(Boolean).join(" ") || "Persona";

type SesionFila = { id: string; empieza_en: string; plazas: number; estado: string; tipos_clase: { nombre: string } | null };
type ReservaFila = { id: string; sesion_id: string; user_id: string; asistencia: string | null; es_prueba: boolean | null };

// «Mis clases»: las clases que da esta persona (próximas y de los últimos días) y quién va a cada una.
// No enseña dinero: eso lo ve solo la administradora en Informes.
export default async function MisClases() {
  const supabase = await createClient();
  const { data: sesion } = await supabase.auth.getClaims();
  const userId = sesion?.claims?.sub;
  if (!userId) redirect("/entrar");

  const admin = createAdminClient();
  const { data: yo } = await admin.from("profiles").select("rol, es_coach").eq("id", userId).maybeSingle();
  if (!yo || (yo.rol !== "admin" && !yo.es_coach)) redirect("/inicio");

  const ahora = Date.now();
  const desde = new Date(ahora - 30 * 86_400_000).toISOString();
  const hasta = new Date(ahora + 14 * 86_400_000).toISOString();
  const { data: sesionesBd } = await admin
    .from("sesiones_clase")
    .select("id, empieza_en, plazas, estado, tipos_clase(nombre)")
    .eq("coach_id", userId)
    .gte("empieza_en", desde)
    .lt("empieza_en", hasta)
    .order("empieza_en");
  const sesiones = (sesionesBd ?? []) as unknown as SesionFila[];

  const ids = sesiones.map((s) => s.id);
  const { data: reservasBd } = ids.length ? await admin.from("reservas").select("id, sesion_id, user_id, asistencia, es_prueba").in("sesion_id", ids).eq("estado", "reservada") : { data: [] };
  const reservas = (reservasBd ?? []) as ReservaFila[];
  const personaIds = [...new Set(reservas.map((r) => r.user_id))];
  const { data: perfiles } = personaIds.length ? await admin.from("profiles").select("id, nombre, apellidos").in("id", personaIds) : { data: [] };
  const nombres = new Map((perfiles ?? []).map((p) => [p.id as string, corto(p.nombre as string | null, p.apellidos as string | null)]));

  const futuras = sesiones.filter((s) => new Date(s.empieza_en).getTime() > ahora && s.estado !== "cancelada");
  const pasadas = sesiones.filter((s) => new Date(s.empieza_en).getTime() <= ahora && s.estado !== "cancelada").reverse();
  const delMes = pasadas.filter((s) => new Date(s.empieza_en).toLocaleDateString("sv-SE", { timeZone: ZONA }).slice(0, 7) === new Date().toLocaleDateString("sv-SE", { timeZone: ZONA }).slice(0, 7));
  const asistenciasMes = delMes.reduce((suma, s) => suma + reservas.filter((r) => r.sesion_id === s.id && r.asistencia !== "no_asistio").length, 0);

  const tarjeta = (s: SesionFila, puedeMarcar: boolean) => {
    const apuntados = reservas.filter((r) => r.sesion_id === s.id);
    return (
      <li key={s.id} className={e.clase}>
        <div className={e.cabecera}>
          <b>
            {hora(s.empieza_en)} · {s.tipos_clase?.nombre ?? "Clase"}
          </b>
          <span className={e.dia}>{diaLargo(s.empieza_en)}</span>
          <span className={e.plazas}>
            {apuntados.length}/{s.plazas}
          </span>
        </div>
        {apuntados.length === 0 ? (
          <p className={e.vacio}>Nadie apuntado.</p>
        ) : (
          <ul className={e.personas}>
            {apuntados.map((r) => (
              <FilaAsistente key={r.id} reservaId={r.id} nombre={nombres.get(r.user_id) ?? "Persona"} prueba={!!r.es_prueba} asistencia={r.asistencia} editable={puedeMarcar} />
            ))}
          </ul>
        )}
      </li>
    );
  };

  return (
    <main className={`${styles.pagina} ${styles.paginaAncha}`}>
      <BarraSuperior izquierda={{ href: "/inicio", texto: "volver" }} />
      <div className={e.contenido}>
        <h1 className={e.titulo}>Mis clases</h1>
        <div className={e.cifras}>
          <div>
            <span>Clases que he dado este mes</span>
            <b>{delMes.length}</b>
          </div>
          <div>
            <span>Personas que han venido</span>
            <b>{asistenciasMes}</b>
          </div>
          <div>
            <span>Próximas (14 días)</span>
            <b>{futuras.length}</b>
          </div>
        </div>

        <h2 className={e.subtitulo}>Próximas clases</h2>
        {futuras.length === 0 ? <p className={e.vacio}>No tienes clases en los próximos 14 días.</p> : <ul className={e.lista}>{futuras.map((s) => tarjeta(s, false))}</ul>}

        <h2 className={e.subtitulo}>Últimos 30 días</h2>
        <p className={e.ayuda}>Marca quién no vino. Lo que no marques se cuenta como que vino.</p>
        {pasadas.length === 0 ? <p className={e.vacio}>Todavía no hay clases dadas en este periodo.</p> : <ul className={e.lista}>{pasadas.map((s) => tarjeta(s, true))}</ul>}
      </div>
    </main>
  );
}

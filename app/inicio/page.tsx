import { recuperables } from "@/lib/recuperar";
import { redirect } from "next/navigation";
import Link from "next/link";
import { quien, yo } from "@/lib/yo";
import { aviso } from "@/lib/acceso";
import { createAdminClient } from "@/lib/supabase/admin";
import { clave, diaLargo, euro, fecha, hora, hoy, lunes, mas } from "@/lib/dia";
import { Fila, Lista } from "../ui";

type Reserva = { estado: string; asistencia: string | null; sesiones_clase: { empieza_en: string; tipos_clase: { nombre: string } | null } };

// Primera pantalla del alumnado: lo de hoy, lo pendiente y cuatro cifras suyas.
export default async function Inicio() {
  const antes = await quien();
  // Primero el alta (pantalla a pantalla) y después los textos legales.
  if (antes && !antes.completo && !antes.esAdmin && !antes.equipo) redirect("/datos");
  const q = await yo();
  if (q.esAdmin) redirect("/admin/inicio");
  if (q.equipo && q.gestion) redirect("/admin/inicio");
  if (!q.completo) redirect("/datos");

  const { t } = q;
  const db = createAdminClient();
  const ahora = new Date().toISOString();
  const dia = hoy();
  const conClases = q.reservas && q.conReservas !== "bloqueado";
  const conOnline = q.online && q.planOnline !== "bloqueado";
  const [{ data: res }, { data: ent }, { data: rutinas }, { data: bonos }, { data: pagos }, { data: huecos }, { count: fijas }] = await Promise.all([
    db.from("reservas").select("estado, asistencia, sesiones_clase!inner(empieza_en, tipos_clase(nombre))").eq("user_id", q.id).in("estado", ["reservada", "cancelada", "cancelada_tarde"]).limit(1000),
    db.from("entrenos").select("id, sesion_id, nombre_sesion, estado, empezado_en, duracion_seg").eq("user_id", q.id).in("estado", ["en_curso", "terminado"]).order("empezado_en", { ascending: false }).limit(400),
    db.from("rutinas").select("id, rutina_sesiones(id, nombre, orden, archivada)").eq("user_id", q.id).eq("estado", "publicada").order("publicada_en", { ascending: false }),
    db.from("bonos").select("clases_restantes, caduca_en").eq("user_id", q.id).eq("estado", "activo").neq("servicio", "online"),
    db.from("pagos").select("id, importe_centimos, vence_en").eq("user_id", q.id).eq("estado", "pendiente"),
    db.from("lista_espera").select("sesion_id").eq("user_id", q.id).gt("ofrecida_hasta", ahora),
    db.from("plazas_fijas").select("user_id", { count: "exact", head: true }).eq("user_id", q.id),
  ]);

  const todas = ((res ?? []) as unknown as Reserva[]).sort((a, b) => a.sesiones_clase.empieza_en.localeCompare(b.sesiones_clase.empieza_en));
  const clases = todas.filter((r) => r.estado === "reservada");
  // Las que canceló la persona; las que se anulan enteras ("cancelada_clase") no cuentan aquí.
  const canceladas = todas.filter((r) => r.estado !== "reservada");
  const proxima = clases.find((r) => Date.parse(r.sesiones_clase.empieza_en) > Date.parse(ahora));
  const hechas = clases.filter((r) => Date.parse(r.sesiones_clase.empieza_en) <= Date.parse(ahora) && r.asistencia !== "no_asistio");
  const entrenos = (ent ?? []).filter((e) => e.estado === "terminado");
  const abierto = (ent ?? []).find((e) => e.estado === "en_curso");

  // El entrenamiento que toca: el día siguiente al último hecho de la rutina publicada.
  const sesiones = (rutinas?.[0]?.rutina_sesiones ?? []).filter((s) => !s.archivada).sort((a, b) => a.orden - b.orden);
  const ultima = sesiones.findIndex((s) => s.id === entrenos.find((e) => sesiones.some((x) => x.id === e.sesion_id))?.sesion_id);
  const toca = sesiones.length ? sesiones[(ultima + 1) % sesiones.length] : null;
  const hechoHoy = entrenos.find((e) => clave(e.empezado_en) === dia);

  const saldo = (bonos ?? []).filter((b) => !b.caduca_en || Date.parse(b.caduca_en) > Date.parse(ahora));
  // Sin hacer todavía: lo que queda en la tarifa más lo ya reservado (reservar no cuenta como hecha).
  const reservadasPorVenir = clases.filter((r) => Date.parse(r.sesiones_clase.empieza_en) > Date.parse(ahora)).length;
  const quedan = saldo.reduce((n, b) => n + b.clases_restantes, 0) + (saldo.length ? reservadasPorVenir : 0);
  const caduca = saldo.map((b) => b.caduca_en).filter((x): x is string => !!x).sort()[0];

  // Semanas seguidas con alguna clase o entrenamiento. La semana en curso no rompe la racha.
  const activas = new Set([...hechas.map((r) => r.sesiones_clase.empieza_en), ...entrenos.map((e) => e.empezado_en as string)].map((x) => lunes(clave(x))));
  let semana = lunes(dia), racha = activas.has(semana) ? 1 : 0;
  for (semana = mas(semana, -7); activas.has(semana); semana = mas(semana, -7)) racha++;

  const mes = dia.slice(0, 7);
  const cifras: [string | number, string][] = [];
  const de = (n: number, uno: [string, string], varios: [string, string]): [number, string] => [n, t(...(n === 1 ? uno : varios))];
  const entrenosMes = de(entrenos.filter((e) => clave(e.empezado_en).startsWith(mes)).length, ["entreno este mes", "workout this month"], ["entrenos este mes", "workouts this month"]);
  if (conClases) {
    cifras.push(de(clases.filter((r) => clave(r.sesiones_clase.empieza_en).startsWith(mes)).length, ["clase este mes", "class this month"], ["clases este mes", "classes this month"]));
    if (saldo.length) cifras.push([quedan, t(quedan === 1 ? "clase por hacer" : "clases por hacer", quedan === 1 ? "class left" : "classes left") + (caduca ? ` · ${`${t("hasta el", "until")} ${fecha(caduca, q.en)}`.replace(/ /g, "\u00a0")}` : "")]);
    cifras.push(de(canceladas.filter((r) => clave(r.sesiones_clase.empieza_en).startsWith(mes)).length, ["cancelada este mes", "cancelled this month"], ["canceladas este mes", "cancelled this month"]));
  }
  if (conOnline) {
    cifras.push(de(entrenos.filter((e) => clave(e.empezado_en) >= lunes(dia)).length, ["entreno esta semana", "workout this week"], ["entrenos esta semana", "workouts this week"]));
    cifras.push(entrenosMes);
  }
  if (conClases || conOnline) cifras.push(de(racha, ["semana seguida", "week in a row"], ["semanas seguidas", "weeks in a row"]));
  if (conClases && !conOnline) cifras.push(de(hechas.filter((r) => clave(r.sesiones_clase.empieza_en).startsWith(dia.slice(0, 4))).length, ["clase hecha este año", "class done this year"], ["clases hechas este año", "classes done this year"]));

  // Gráfica: clases hechas y entrenos de las últimas seis semanas.
  const semanas = [5, 4, 3, 2, 1, 0].map((i) => {
    const desde = mas(lunes(dia), -7 * i);
    const en = (iso: string) => lunes(clave(iso)) === desde;
    return { desde, c: conClases ? hechas.filter((r) => en(r.sesiones_clase.empieza_en)).length : 0, e: conOnline ? entrenos.filter((x) => en(x.empezado_en)).length : 0 };
  });
  const tope = Math.max(3, ...semanas.map((s) => s.c + s.e));

  const hayHoy = [
    !!huecos?.length && <Fila key="hueco" href="/clases?v=mias" t={t("Se ha liberado una plaza", "A spot opened up")} s={t("Confírmala antes de que pase tu turno", "Confirm it before your turn ends")} />,
    conClases && proxima && <Fila key="clase" href="/clases?v=mias" t={clave(proxima.sesiones_clase.empieza_en) === dia ? t("Hoy tienes clase", "You have class today") : t("Tu próxima clase", "Your next class")} s={`${diaLargo(proxima.sesiones_clase.empieza_en, q.en)} · ${hora(proxima.sesiones_clase.empieza_en)} · ${proxima.sesiones_clase.tipos_clase?.nombre ?? ""}`} />,
    conClases && !fijas && !proxima && quedan > 0 && <Fila key="reservar" href="/clases" t={t("Reserva tu próxima clase", "Book your next class")} s={t("No tienes ninguna reservada", "You have none booked")} />,
    conOnline && abierto && <Fila key="abierto" href={`/entreno/${abierto.id}`} t={t("Tienes un entreno a medias", "Workout in progress")} s={abierto.nombre_sesion} />,
    conOnline && !abierto && hechoHoy && <Fila key="hecho" href={`/entreno/${hechoHoy.id}`} t={t("Entrenamiento de hoy hecho", "Today's workout done")} s={hechoHoy.nombre_sesion} d={<span className="pill ok">✓</span>} />,
    conOnline && !abierto && !hechoHoy && toca && <Fila key="toca" href={`/rutina/${toca.id}`} t={t("Tu entrenamiento", "Your workout")} s={toca.nombre} />,
    ...(pagos ?? []).map((p) => <Fila key={p.id} t={t("Pago pendiente", "Payment due")} s={`${euro(p.importe_centimos)}${p.vence_en ? ` · ${fecha(p.vence_en, q.en)}` : ""}`} d={<span className="pill am">{t("Pendiente", "Pending")}</span>} />),
  ];

  const porRecuperar = await recuperables(q.id);
  if (porRecuperar.length) hayHoy.unshift(<Fila key="recuperar" href="/clases" t={t(`${porRecuperar.length} ${porRecuperar.length === 1 ? "clase" : "clases"} por recuperar`, `${porRecuperar.length} ${porRecuperar.length === 1 ? "class" : "classes"} to rebook`)} s={`${t("Reserva antes del", "Book before")} ${fecha(porRecuperar[0].hasta, q.en)}`} />);
  const avisos = [...new Set([q.reservas ? aviso(q.conReservas, q.en) : null, q.online ? aviso(q.planOnline, q.en) : null].filter(Boolean))];

  return (
    <>
      <h1>{t("Hola", "Hi")} {q.nombre.split(" ")[0]}</h1>
      {avisos.map((a) => <p className="nota-acceso" key={a}>{a}</p>)}
      <h2>{t("Para hoy", "For today")}</h2>
      <Lista vacio={t("No tienes nada pendiente", "Nothing pending")}>{hayHoy}</Lista>
      {!!cifras.length && (
        <>
          <h2>{t("Tu actividad", "Your activity")}</h2>
          <div className="cifras dos">{cifras.map(([n, texto]) => <div key={texto}><b>{n}</b><small>{texto}</small></div>)}</div>
          <h2>{t("Últimas 6 semanas", "Last 6 weeks")}</h2>
          <div className="tarj">
            <div className="semanas">
              {semanas.map((s) => (
                <div key={s.desde} title={`${fecha(s.desde, q.en)}: ${s.c} ${t("clases", "classes")}, ${s.e} ${t("entrenos", "workouts")}`}>
                  <b>{s.c + s.e || ""}</b>
                  <span className="col">
                    {!!s.e && <i className="e" style={{ height: `${(s.e / tope) * 100}%` }} />}
                    {!!s.c && <i className="c" style={{ height: `${(s.c / tope) * 100}%` }} />}
                  </span>
                  <small>{fecha(s.desde, q.en)}</small>
                </div>
              ))}
            </div>
            <p className="sem-ley">
              {conClases && <span><i className="c" />{t("Clases", "Classes")}</span>}
              {conOnline && <span><i className="e" />{t("Entrenos", "Workouts")}</span>}
            </p>
          </div>
        </>
      )}
      {conClases && !fijas && q.conReservas !== "caducado" && quedan > reservadasPorVenir && <p><Link className="b ancho" href="/clases">{t("Reservar clase", "Book a class")}</Link></p>}
    </>
  );
}

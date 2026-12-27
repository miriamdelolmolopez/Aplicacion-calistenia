import { redirect } from "next/navigation";
import Apuntados from "./Apuntados";
import { apuntadosDe } from "@/lib/apuntados";
import { nombreVisible } from "@/lib/regalos";
import { recuperables } from "@/lib/recuperar";
import { porVenir } from "@/lib/porVenir";
import { yo } from "@/lib/yo";
import { aviso } from "@/lib/acceso";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { avanzar } from "@/lib/reglas-clase";
import { deClase, type AjustesRes } from "@/lib/config-reservas";
import { misClases } from "@/lib/cupos";
import { clave, diaLargo, fecha, hora, hoy, lunes, mas } from "@/lib/dia";
import { Fila, Lista, Pestanas, Semana } from "../ui";
import { Boton } from "../Cliente";
import { apuntarEspera, cancelar, reservar, salirEspera } from "./acciones";
import Link from "next/link";

type Clase = { libres: number; id: string; tipo: string; empieza_en: string; plazas: number; estado: string; ocupadas: number; mi_reserva: string | null; en_espera: boolean; posicion: number; hay_espera: number; incluido: boolean; servicio: string; motivo?: "bono" | "fija"; suFija?: boolean };

export default async function Reservas({ searchParams }: PageProps<"/clases">) {
  const q = await yo();
  const sp = await searchParams;
  const mias = sp.v === "mias";
  const { t } = q;
  if (!q.reservas) redirect("/inicio"); // sin tarifa de clases no hay nada que reservar
  const db = createAdminClient();
  const supabase = await createClient();
  const { data } = await supabase.rpc("clases_proximas", { p_dias: 28 });
  const clases = await misClases(q.id, q.rol, (data ?? []) as Clase[]);

  const { data: fijas } = await db.rpc("es_fija", { p_user: q.id });
  const porRecuperar = await recuperables(q.id);

  // Las listas de espera en las que estoy se ponen al día al entrar.
  for (const c of clases.filter((c) => c.en_espera)) await avanzar(c.id);

  const [{ data: bonos }, { data: detalle }, { data: esperas }] = await Promise.all([
    db.from("bonos").select("id, servicio, estado, clases_total, clases_restantes, activo_desde, caduca_en, sin_caducidad, tipos_bono(nombre)").eq("user_id", q.id).in("estado", ["activo", "en_cola", "agotado"]).neq("servicio", "online"),
    db.from("sesiones_clase").select("*, tipos_clase(*)").in("id", clases.map((c) => c.id)),
    db.from("lista_espera").select("*").eq("user_id", q.id),
  ]);
  const apuntados = await apuntadosDe(clases.map((c) => c.id));
  // Los enlaces de videollamada de mis reservas.
  const { data: conEnlace } = await db.from("clase_enlaces").select("sesion_id, enlace").in("sesion_id", clases.filter((c) => c.mi_reserva).map((c) => c.id));
  const enlaces = new Map((conEnlace ?? []).map((x) => [x.sesion_id as string, x.enlace as string]));
  const ajusteDe = new Map(((detalle ?? []) as unknown as ({ id: string; tipos_clase: Record<string, unknown> } & AjustesRes)[]).map((x) => [x.id, deClase(x, x.tipos_clase)]));
  const turno = new Map((esperas ?? []).map((e) => [e.sesion_id as string, e.ofrecida_hasta as string | null]));
  const online = new Set(((detalle ?? []) as { id: string; online?: boolean }[]).filter((x) => x.online).map((x) => x.id));
  const { data: perfil } = await db.from("profiles").select("zona_horaria").eq("id", q.id).maybeSingle();
  const zona = perfil?.zona_horaria as string | undefined;
  const reservadas = await porVenir(((bonos ?? []) as { id: string }[]).map((b) => b.id));
  // eslint-disable-next-line react-hooks/purity
  const ahora = Date.now();
  // Tarifa en vigor con todo gastado o reservado: en vez del botón, se dice.
  const sinReservas = !!bonos?.length && (bonos as { clases_restantes: number }[]).every((b) => b.clases_restantes <= 0);

  function fila(c: Clase, conDia: boolean) {
    const aj = ajusteDe.get(c.id);
    const empieza = Date.parse(c.empieza_en);
    const libres = c.libres;
    const limite = empieza - (aj?.cancelacion_horas ?? 12) * 36e5;
    const cierre = aj?.cierre_min ?? 0;
    const cerrada = cierre > 0 && ahora > empieza - cierre * 6e4;
    const ofrecida = turno.get(c.id);
    const miTurno = !!ofrecida && Date.parse(ofrecida) > ahora;
    const boton = (accion: (f: FormData) => Promise<void>, texto: string, clase = "b", confirma?: string) => (
      <form action={accion}>
        <input type="hidden" name="sesion" value={c.id} />
        <input type="hidden" name="v" value={mias ? "v=mias" : `d=${clave(c.empieza_en)}`} />
        <Boton clase={clase} confirma={confirma}>{texto}</Boton>
      </form>
    );
    let info = libres ? t(`Quedan ${libres} de ${c.plazas} plazas`, `${libres} of ${c.plazas} spots left`) : t(`Completa (${c.plazas} plazas)`, `Full (${c.plazas} spots)`) + (c.hay_espera ? ` · ${c.hay_espera} ${t("en espera", "waiting")}` : "");
    let acc: React.ReactNode = null;
    const enlace = c.mi_reserva ? enlaces.get(c.id) : undefined;
    if (c.estado !== "programada") return <Fila key={c.id} t={`${hora(c.empieza_en)} · ${c.tipo}`} s={conDia ? diaLargo(c.empieza_en, q.en) : ""} d={<span className="pill mal">{t("Cancelada", "Cancelled")}</span>} />;
    if (empieza <= ahora) info = t("Ya ha empezado", "Already started");
    else if (c.mi_reserva) {
      const tarde = ahora > limite;
      const quedan = info;
      info = tarde ? t("Apuntado/a · si cancelas ahora, la clase cuenta", "Booked · cancelling now still counts") : t("Apuntado/a · cancela gratis hasta ", "Booked · free cancel until ") + `${diaLargo(new Date(limite).toISOString(), q.en)}, ${hora(new Date(limite).toISOString())}`;
      info = `${quedan} · ${info}`;
      if (c.suFija) info = `${t("Tu plaza fija", "Your fixed spot")} · ${info}`;
      acc = <>{enlace && <a className="b s" href={enlace} target="_blank" rel="noreferrer">{t("Videollamada", "Video call")}</a>}{boton(cancelar, t("Cancelar", "Cancel"), "b x", tarde ? t("Fuera de plazo: la clase te va a contar. ¿Cancelar?", "Too late: the class will still count. Cancel?") : t("¿Cancelar la reserva?", "Cancel booking?"))}</>;
    } else if (miTurno) {
      info = t("Hay plaza para ti · acepta antes de las ", "Your turn · accept before ") + hora(ofrecida);
      acc = <>{boton(reservar, t("Aceptar", "Accept"))}{boton(salirEspera, t("Paso", "Pass"), "b x")}</>;
    } else if (c.en_espera) {
      info = t(`En espera: eres la n.º ${c.posicion} de ${c.hay_espera}`, `Waiting: number ${c.posicion} of ${c.hay_espera}`);
      acc = <>{libres > 0 && !cerrada ? boton(reservar, t("Reservar", "Book")) : null}{boton(salirEspera, t("Salir", "Leave"), "b x")}</>;
    } else if (c.motivo === "bono") {
      info = `${info} · ${t("No tienes un bono compatible para reservar esta clase", "Your pass does not cover this class")}`;
    } else if (c.motivo === "fija") {
      info = `${info} · ${t("Tu plaza fija es en otro horario. Si cancelas la tuya y aquí hay hueco, díselo a Miriam y te apunta", "Your fixed spot is at another time. If you cancel yours and there is room here, tell Miriam and she will book you in")}`;
    } else if (q.conReservas === "bloqueado" || (q.conReservas === "caducado" && !porRecuperar.some((r) => empieza <= Date.parse(r.hasta)))) {
      // Sin botón: el aviso de arriba ya lo explica.
    } else if (sinReservas && !porRecuperar.some((r) => empieza <= Date.parse(r.hasta))) {
      acc = <span className="sin-reservas"><small>{t("Reservas insuficientes", "Not enough bookings left")}</small></span>;
    } else if (libres) {
      if (cerrada) info = t("Reservas cerradas", "Bookings closed");
      else acc = boton(reservar, t("Reservar", "Book"));
    } else acc = boton(apuntarEspera, t("Lista de espera", "Waiting list"), "b s");
    // Las online enseñan además la hora de donde vive la persona.
    if (online.has(c.id) && zona && zona !== "Europe/Madrid") info += ` · Online · ${t("tu hora", "your time")} ${new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: zona }).format(empieza)}`;
    return <Fila key={c.id} t={`${hora(c.empieza_en)} · ${c.tipo}`} s={<>{(conDia ? diaLargo(c.empieza_en, q.en) + " · " : "") + info}<Apuntados gente={apuntados.get(c.id) ?? []} /></>} d={<span className="acc">{acc}</span>} />;
  }

  const cabecera = (
    <>
      <h1>{t("Reservas", "Bookings")}</h1>
      <Pestanas actual={mias ? "mias" : "res"} items={[["res", t("Reservar", "Book"), "/clases"], ["mias", t("Mis reservas", "My bookings"), "/clases?v=mias"]]} />
      {aviso(q.conReservas, q.en) && <p className="nota-acceso">{aviso(q.conReservas, q.en)}</p>}
      {!!fijas && <p><small>{t("Tienes plaza fija. Si no puedes venir, cancela a tiempo y podrás recuperar la clase en otro hueco.", "You have a fixed spot. If you cannot make it, cancel in time and you can rebook the class in another slot.")}</small></p>}
      {!!porRecuperar.length && <p className="nota-acceso">{t(`Tienes ${porRecuperar.length} ${porRecuperar.length === 1 ? "clase" : "clases"} por recuperar. Reserva otro hueco antes del `, `You have ${porRecuperar.length} ${porRecuperar.length === 1 ? "class" : "classes"} to rebook. Book another slot before `)}{diaLargo(porRecuperar[0].hasta, q.en)}.</p>}
    </>
  );

  if (mias) {
    // Mismos colores que en la ficha que ve el equipo.
    const estados = {
      proxima: [t("Reservada", "Booked"), ""],
      asistio: [t("Asististe", "Attended"), "ok"],
      novino: [t("No fuiste", "Missed"), "mal"],
      cancelo: [t("Cancelada", "Cancelled"), "am"],
      anulada: [t("Anulada", "Voided"), "n"],
    } as const;
    const mes = typeof sp.mes === "string" && /^\d{4}-\d{2}$/.test(sp.mes) ? sp.mes : hoy().slice(0, 7);
    // Todas las reservas, también las anuladas: en el calendario hay un punto por cada una.
    const { data: suyas } = await db.from("reservas").select("estado, asistencia, clase_devuelta, sesiones_clase!inner(empieza_en, estado, tipos_clase(nombre))").eq("user_id", q.id)
      .gte("sesiones_clase.empieza_en", mes + "-01T00:00:00+01:00").limit(1000);
    const delMes = ((suyas ?? []) as unknown as { estado: string; asistencia: string | null; clase_devuelta: boolean | null; sesiones_clase: { empieza_en: string; estado: string; tipos_clase: { nombre: string } } }[])
      .filter((r) => clave(r.sesiones_clase.empieza_en).startsWith(mes))
      .sort((a, b) => b.sesiones_clase.empieza_en.localeCompare(a.sesiones_clase.empieza_en))
      .map((r) => {
        const llegada = Date.parse(r.sesiones_clase.empieza_en) <= ahora;
        const estado: keyof typeof estados = r.estado === "reservada" && r.sesiones_clase.estado === "programada"
          ? (!llegada ? "proxima" : r.asistencia === "no_asistio" ? "novino" : "asistio")
          : r.estado === "cancelada_clase" || r.sesiones_clase.estado !== "programada" || r.clase_devuelta ? "anulada" : "cancelo";
        return { ...r, estado };
      });
    const puntos = new Map<number, (keyof typeof estados)[]>();
    for (const r of [...delMes].reverse()) {
      const d = Number(clave(r.sesiones_clase.empieza_en).slice(8));
      puntos.set(d, [...(puntos.get(d) ?? []), r.estado]);
    }
    const historial = delMes.filter((r) => r.estado !== "proxima");
    const punto = (k: keyof typeof estados) => "p-" + k + (k === "proxima" || k === "asistio" ? "" : " equis");
    const [a, m] = mes.split("-").map(Number);
    const hueco = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7;
    const otro = (n: number) => new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7);
    return (
      <>
        {cabecera}
        <h2>{t("Próximas", "Upcoming")}</h2>
        <Lista>{clases.filter((c) => (c.mi_reserva || c.en_espera) && Date.parse(c.empieza_en) > ahora).map((c) => fila(c, true))}</Lista>
        <h2>{t("Historial", "History")}</h2>
        <div className="flechas">
          <Link href={`/clases?v=mias&mes=${otro(-1)}`}>‹</Link>
          <b>{new Intl.DateTimeFormat(q.en ? "en-GB" : "es-ES", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(a, m - 1, 15)))}</b>
          <Link href={`/clases?v=mias&mes=${otro(1)}`}>›</Link>
        </div>
        <div className="mes cal">
          {(q.en ? "MTWTFSS" : "LMXJVSD").split("").map((l, i) => <span className="gris" key={i}>{l}</span>)}
          {Array.from({ length: hueco }, (_, i) => <span key={"h" + i} />)}
          {Array.from({ length: new Date(Date.UTC(a, m, 0)).getUTCDate() }, (_, i) => (
            <span className="dia" key={i}>
              {i + 1}
              <span className="puntos">{(puntos.get(i + 1) ?? []).map((k, n) => <i key={n} className={punto(k)} title={estados[k][0]} />)}</span>
            </span>
          ))}
        </div>
        <div className="leyenda">{(Object.keys(estados) as (keyof typeof estados)[]).map((k) => <span key={k}><i className={punto(k)} />{estados[k][0]}</span>)}</div>
        <Lista>{historial.map((r, i) => <Fila key={i} t={r.sesiones_clase.tipos_clase.nombre} s={`${diaLargo(r.sesiones_clase.empieza_en, q.en)} · ${hora(r.sesiones_clase.empieza_en)}`} d={<span className={"pill " + estados[r.estado][1]}>{estados[r.estado][0]}</span>} />)}</Lista>
      </>
    );
  }

  const inicio = typeof sp.d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) ? sp.d : clases.find((c) => Date.parse(c.empieza_en) > ahora) ? clave(clases.find((c) => Date.parse(c.empieza_en) > ahora)!.empieza_en) : hoy();
  const l = lunes(inicio);
  if (q.conReservas === "bloqueado") return <>{cabecera}</>;
  return (
    <>
      {cabecera}
      {((bonos ?? []) as unknown as { id: string; servicio: string; clases_total: number; clases_restantes: number; activo_desde: string | null; caduca_en: string | null; estado: string; tipos_bono: { nombre: string } | null }[]).map((b) => {
        const futuras = reservadas.get(b.id) ?? 0;
        const hechas = Math.max(0, b.clases_total - b.clases_restantes - futuras);
        // Una tarifa ya gastada deja de enseñarse cuando hay otra más nueva.
        if (!b.clases_restantes && !futuras && ((bonos ?? []) as { caduca_en: string | null }[]).some((x) => (x.caduca_en ?? "") > (b.caduca_en ?? "9"))) return null;
        return (
        <div className="tarj" key={b.id}>
          <b>{nombreVisible(b.tipos_bono?.nombre, q.en ? "en" : "es") || t("Bono", "Pass")}</b> · {hechas} {t("de", "of")} {b.clases_total} {t("realizadas", "done")} · {t("te quedan", "left:")} {b.clases_total - hechas}{futuras ? ` (${futuras} ${futuras === 1 ? t("reservada", "booked") : t("reservadas", "booked")})` : ""}
          <div className="barra"><i style={{ width: `${(hechas / Math.max(1, b.clases_total)) * 100}%` }} /></div>
          <small>{b.estado === "en_cola" ? (b.activo_desde && new Date(b.activo_desde) > new Date() ? `${t("Empieza el", "Starts on")} ${fecha(b.activo_desde, q.en)}` : (bonos ?? []).some((x) => x.id !== b.id && x.servicio === b.servicio && x.estado !== "en_cola") ? t("Empieza al acabar el actual", "Starts after the current one") : t("Todavía sin activar", "Not active yet")) : b.caduca_en ? `${t("Del", "From")} ${fecha(b.activo_desde, q.en)} ${t("al", "to")} ${fecha(b.caduca_en, q.en)}` : t("Se activa con tu primera reserva", "Starts with your first booking")}</small>
        </div>
        );
      })}
      <div className="flechas">
        <Link href={`/clases?d=${mas(l, -7)}`}>‹</Link>
        <b>{new Intl.DateTimeFormat(q.en ? "en-GB" : "es-ES", { month: "long", timeZone: "UTC" }).format(new Date(inicio + "T12:00:00Z"))}</b>
        <Link href={`/clases?d=${mas(l, 7)}`}>›</Link>
      </div>
      <Semana dias={[0, 1, 2, 3, 4, 5, 6].map((i) => mas(l, i))} actual={inicio} href={(d) => `/clases?d=${d}`} en={q.en} />
      <Lista vacio={t("No hay clases este día", "No classes this day")}>{clases.filter((c) => clave(c.empieza_en) === inicio).map((c) => fila(c, false))}</Lista>
    </>
  );
}

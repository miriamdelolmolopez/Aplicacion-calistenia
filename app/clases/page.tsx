"use client";

import Icono from "../Icono";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import Avatar from "../Avatar";
import BarraSuperior from "../BarraSuperior";
import { obtenerMisBonos } from "../cuenta/acciones";
import styles from "../formularios.module.css";
import { obtenerFotos, obtenerProfe } from "../perfil/acciones";
import { textos, type ClaveTexto } from "../textos";
import PanelFiltros from "../PanelFiltros";
import { useIdioma } from "../useIdioma";
import { useNombresEn } from "../useNombresEn";
import estilos from "./clases.module.css";
import { IconoPapelera } from "../admin/comunes/iconos";
import CancelarClaseAdmin from "./CancelarClaseAdmin";
import DatosTaller from "./DatosTaller";
import ListaApuntados from "./ListaApuntados";
import ReservaConfirmada, { type ClaseConfirmada } from "./ReservaConfirmada";
import SaberMas from "./SaberMas";
import { claveDia, textoDia, textoHora } from "@/lib/fechas";
import { vistaAlumnaActiva } from "../useMiPerfil";
import { createClient } from "@/lib/supabase/client";
import { leerComo } from "../rutina/useComo";
import {
  cancelarClaseCoach,
  cancelarMiReserva,
  obtenerClasesPasadas,
  obtenerCoachesClases,
  soyCoach,
  reservarClase,
  obtenerAvisosApuntados,
  obtenerCanceladas,
  salirListaEspera,
  unirseListaEspera,
  type CanceladaClase,
} from "./acciones";
import Cargando from "../Cargando";
import { horasGeneralesCancelar } from "@/lib/plazoCancelar";

type Clase = {
  id: string;
  tipo: string;
  empieza_en: string;
  plazas: number;
  estado: string;
  ocupadas: number;
  mi_reserva: string | null;
  apuntados: string[];
  apuntados_ids: string[];
  plazas_prueba: number;
  ocupadas_prueba: number;
  en_espera: boolean;
  posicion: number;
  hay_espera: number;
  prioridad: boolean;
  duracion_min: number;
  tarde: boolean; // quedan menos horas que el límite de cancelación
  horasCancelacion: number; // límite de cancelación de este tipo de clase
  creditos: number; // cuántas clases del bono gasta
  servicio: string;
  incluido: boolean; // puede reservarla según lo que tiene contratado
};

type Aviso = { tipo: "ok" | "error"; clave: ClaveTexto; clase?: Clase; dato?: string };

type Datos = {
  sinEspera: string[]; // tipos de clase sin lista de espera
  horas: number;
  horasIndividual: number;
  dias: number;
  hoy: string;
  rol: string;
  datosCompletos: boolean;
  pruebaGastada: boolean;
  restantes: number | null;
  lista: Clase[];
  pasadas: Clase[]; // solo para la administradora: las clases de las semanas anteriores
  tambienAlumno: boolean; // administradora que además es alumna: reserva con su tarifa
  vistaAlumna: boolean; // la administradora está viendo la app como la ve un/a alumno/a
};

// Cuántas semanas hacia atrás puede mirar la administradora.
const SEMANAS_ATRAS = 12;

// Lee todo lo que necesita la pantalla (no cambia ningún estado).
async function obtenerDatos(): Promise<Datos> {
  const supabase = createClient();

  // Lo que no depende de otra consulta se pide a la vez (antes iba todo una consulta tras otra).
  const { data: datosSesion } = await supabase.auth.getSession();
  const usuario = datosSesion.session?.user ?? null;
  const como = leerComo(); // «ver como»: la persona elegida en vez de quien llama
  const [{ data: ajustes }, { data: tiposDatos }, { data: perfil }, { data: gastada }, bonos] = await Promise.all([
    supabase.from("ajustes").select("clave, valor"),
    supabase.from("tipos_clase").select("nombre, lista_espera, cancelacion_horas, reserva_dias_max, creditos"),
    usuario
      ? supabase.from("profiles").select("rol, datos_completos, tambien_alumno").eq("id", como ?? usuario.id).maybeSingle()
      : Promise.resolve({ data: null }),
    como ? Promise.resolve({ data: false }) : supabase.rpc("mi_prueba_gastada"),
    obtenerMisBonos(),
  ]);
  const valor = (clave: string, defecto: number) => Number(ajustes?.find((a) => a.clave === clave)?.valor ?? defecto);
  const tiposReglas = new Map(
    ((tiposDatos ?? []) as { nombre: string; lista_espera: boolean; cancelacion_horas: number | null; reserva_dias_max: number | null; creditos: number }[]).map((t) => [t.nombre, t]),
  );
  const sinEspera = [...tiposReglas.values()].filter((t) => !t.lista_espera).map((t) => t.nombre);
  const horas = valor("cancelacion_horas", 2);
  const horasIndividual = valor("cancelacion_horas_individual", 12);
  const dias = valor("reserva_dias_max", 14);

  // Si algún tipo de clase se puede reservar con más antelación que el ajuste general, se piden también esos días.
  const diasConsulta = Math.max(dias, ...[...tiposReglas.values()].map((t) => t.reserva_dias_max ?? 0));
  const { data } = await (como ? supabase.rpc("clases_proximas_como", { p_dias: diasConsulta, p_como: como }) : supabase.rpc("clases_proximas", { p_dias: diasConsulta }));
  const ahora = Date.now();
  const lista = ((data ?? []) as Omit<Clase, "tarde" | "horasCancelacion" | "creditos">[])
    .filter((c) => new Date(c.empieza_en).getTime() - ahora <= (tiposReglas.get(c.tipo)?.reserva_dias_max ?? dias) * 86400000)
    .map((c) => {
      const horasC = tiposReglas.get(c.tipo)?.cancelacion_horas ?? horasGeneralesCancelar(c.servicio, c.empieza_en, horas, horasIndividual);
      return {
        ...c,
        horasCancelacion: horasC,
        creditos: tiposReglas.get(c.tipo)?.creditos ?? 1,
        tarde: new Date(c.empieza_en).getTime() - horasC * 3600 * 1000 < ahora,
      };
    });

  const pasadas: Clase[] =
    perfil?.rol === "admin"
      ? (await obtenerClasesPasadas(SEMANAS_ATRAS)).map((c) => ({ ...c, tarde: false, horasCancelacion: 0, creditos: tiposReglas.get(c.tipo)?.creditos ?? 1 }))
      : [];

  // Solo cuenta el bono de clases grupales (el plan online no tiene clases).
  // (un bono sin clases pero todavía vigente cuenta: la persona tiene tarifa, aunque con 0 clases)
  // También la tarifa que empieza más adelante: ya se pueden reservar sus clases.
  const activos = bonos.filter((b) => (b.estado === "activo" || b.estado === "agotado" || (b.estado === "en_cola" && !!b.activoDesde && !!b.caducaEn && new Date(b.caducaEn).getTime() > ahora)) && b.servicio !== "online");

  return {
    sinEspera,
    horas,
    horasIndividual,
    dias,
    hoy: claveDia(new Date(ahora).toISOString()),
    rol: perfil?.rol ?? "",
    tambienAlumno: !!(perfil as { tambien_alumno?: boolean } | null)?.tambien_alumno,
    datosCompletos: !!perfil?.datos_completos,
    pruebaGastada: gastada === true,
    restantes: activos.length > 0 ? activos.reduce((suma, b) => suma + b.clasesRestantes, 0) : null,
    lista,
    pasadas,
    vistaAlumna: vistaAlumnaActiva(),
  };
}

// Enlaces temporales a las fotos de quienes están apuntados (solo las ven las alumnas).
async function fotosDe(d: Datos): Promise<Record<string, string>> {
  const ids = [...new Set([...d.pasadas, ...d.lista].flatMap((c) => c.apuntados_ids))];
  return ids.length ? obtenerFotos(ids) : {};
}

// Dónde y cómo es cada taller (si es online, el enlace).
type ExtraTaller = { modalidad: "presencial" | "online"; ubicacion: string | null; enlace: string | null };
async function extrasTallerDe(d: Datos): Promise<Record<string, ExtraTaller>> {
  const ids = [...d.pasadas, ...d.lista].filter((c) => c.servicio === "taller").map((c) => c.id);
  if (ids.length === 0) return {};
  const { data } = await createClient().from("sesiones_clase").select("id, modalidad, ubicacion, enlace").in("id", ids);
  return Object.fromEntries(((data ?? []) as (ExtraTaller & { id: string })[]).map((x) => [x.id, x]));
}

// Suma días a una fecha AAAA-MM-DD (sin zonas horarias de por medio).
function sumarDias(clave: string, dias: number): string {
  const d = new Date(`${clave}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return clave;
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

// 0 = lunes … 6 = domingo
const diaSemana = (clave: string) => (new Date(`${clave}T12:00:00Z`).getUTCDay() + 6) % 7;

const LETRAS = {
  es: ["L", "M", "X", "J", "V", "S", "D"],
  en: ["M", "T", "W", "T", "F", "S", "S"],
};

export default function Clases() {
  // useSearchParams necesita estar dentro de un Suspense.
  return (
    <Suspense fallback={<Cargando />}>
      <PantallaClases />
    </Suspense>
  );
}

function PantallaClases() {
  const [idioma] = useIdioma();
  const tr = useNombresEn();
  const t = textos[idioma];
  const router = useRouter();

  const [datos, setDatos] = useState<Datos | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [trabajando, setTrabajando] = useState<string | null>(null);
  const [dia, setDia] = useState<string | null>(null);
  // Si se llega desde «Mis reservas» pulsando un día del calendario (/clases?dia=2026-11-12), se abre ese día.
  const diaPedido = useSearchParams().get("dia");
  const [semana, setSemana] = useState<number | null>(null);
  const [vista, setVista] = useState<"semana" | "mes">("semana");
  const [mesPedido, setMesPedido] = useState<string | null>(null);
  const [fotos, setFotos] = useState<Record<string, string>>({});
  const [extras, setExtras] = useState<Record<string, ExtraTaller>>({});
  const [coaches, setCoaches] = useState<Record<string, { coachId: string; nombre: string; foto: string | null }>>({});
  const [yo, setYo] = useState<{ id: string; esCoach: boolean }>({ id: "", esCoach: false });
  // Quién ha cancelado cada clase (solo la ven la administradora y el coach de esa clase).
  const [canceladas, setCanceladas] = useState<Record<string, CanceladaClase[]>>({});
  // Quién tiene un pago pendiente (rojo) o está probando como invitado/a (naranja); lo ven la administradora y el coach.
  const [avisosApuntados, setAvisosApuntados] = useState<Record<string, "pendiente" | "prueba">>({});

  // (se pide cuando se sabe quién es la persona y las clases que se ven)
  const puedeVerCanceladas = datos?.rol === "admin" || yo.esCoach;
  useEffect(() => {
    if (!datos || !puedeVerCanceladas) return;
    let vigente = true;
    obtenerCanceladas([...datos.pasadas, ...datos.lista].map((c) => c.id)).then(async (r) => {
      if (!vigente) return;
      setCanceladas(r);
      const ids = [...new Set(Object.values(r).flat().map((x) => x.userId))];
      if (ids.length > 0) {
        const f = await obtenerFotos(ids);
        if (vigente) setFotos((previas) => ({ ...previas, ...f }));
      }
    });
    return () => {
      vigente = false;
    };
  }, [datos, puedeVerCanceladas]);

  useEffect(() => {
    if (!datos || !puedeVerCanceladas) return;
    let vigente = true;
    obtenerAvisosApuntados([...datos.pasadas, ...datos.lista].map((c) => c.id)).then((r) => {
      if (vigente) setAvisosApuntados(r);
    });
    return () => {
      vigente = false;
    };
  }, [datos, puedeVerCanceladas]);
  const [profe, setProfe] = useState<{ nombre: string; foto: string | null } | null>(null);
  const [verNombres, setVerNombres] = useState<string | null>(null);
  const [listaClase, setListaClase] = useState<string | null>(null);
  const [descripciones, setDescripciones] = useState<Record<string, { es: string | null; en: string | null }>>({});
  const [saberMas, setSaberMas] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<"todo" | "grupal" | "individual" | "taller">("todo");
  const [confirmada, setConfirmada] = useState<ClaseConfirmada | null>(null);

  const cargar = useCallback(async () => {
    const d = await obtenerDatos();
    setDatos(d);
    setFotos(await fotosDe(d));
    setExtras(await extrasTallerDe(d));
    setCoaches(await obtenerCoachesClases([...d.pasadas, ...d.lista].map((c) => c.id)));
  }, []);

  useEffect(() => {
    obtenerDatos().then(async (d) => {
      setDatos(d);
      setFotos(await fotosDe(d));
      setExtras(await extrasTallerDe(d));
      setCoaches(await obtenerCoachesClases([...d.pasadas, ...d.lista].map((c) => c.id)));
    });
    soyCoach().then(setYo);
    obtenerProfe().then(setProfe);
    createClient()
      .from("tipos_clase")
      .select("nombre, descripcion, descripcion_en")
      .then(({ data }) =>
        setDescripciones(
          Object.fromEntries(
            ((data ?? []) as { nombre: string; descripcion: string | null; descripcion_en: string | null }[]).map((d) => [
              d.nombre,
              { es: d.descripcion, en: d.descripcion_en },
            ]),
          ),
        ),
      );
  }, []);

  // Un/a invitado/a con una prueba gratuita de clases reserva con ella como una alumna.
  const esAlumno = datos?.rol === "alumno" || (datos?.rol === "admin" && datos.tambienAlumno) || (datos?.rol === "invitado" && datos.restantes !== null);
  const esInvitado = datos?.rol === "invitado" && datos.restantes === null;
  // En «Ver como alumno/a» no salen los controles de administradora.
  const esAdmin = datos?.rol === "admin" && !datos.vistaAlumna;
  const veApuntados = datos?.rol === "alumno" || datos?.rol === "admin";

  async function ejecutar(
    c: Clase,
    accion: () => Promise<{ ok: boolean; codigo?: string; devuelta?: boolean; dato?: string }>,
    claveOk: (devuelta?: boolean) => ClaveTexto,
    conCalendario = false,
  ) {
    setAviso(null);
    setConfirmando(null);
    setTrabajando(c.id);
    let r: { ok: boolean; codigo?: string; devuelta?: boolean; dato?: string };
    try {
      r = await accion();
    } catch {
      // Casi siempre: la app instalada tiene una versión vieja. Se avisa y se recarga para que funcione al reintentar.
      setTrabajando(null);
      setAviso({ tipo: "error", clave: "err_version", clase: c });
      setTimeout(() => location.reload(), 1800);
      return;
    }
    setTrabajando(null);
    if (r.ok && conCalendario) {
      setConfirmada({ id: c.id, tipo: c.tipo, empieza_en: c.empieza_en, duracion_min: c.duracion_min });
    } else {
      setAviso(
        r.ok
          ? { tipo: "ok", clave: claveOk(r.devuelta) }
          : { tipo: "error", clave: `err_${r.codigo}` as ClaveTexto, dato: r.dato, clase: c },
      );
    }
    await cargar();
  }

  // El texto de un aviso, con la fecha o los números que lleve («caduca el {x}»…).
  const textoAviso = (a: Aviso) =>
    a.dato
      ? t[a.clave]
          .replace("{x}", a.dato.split("|")[0])
          .replace("{y}", (t as unknown as Record<string, string>)[`servicio_${a.dato.split("|")[1]}`] ?? a.dato.split("|")[1] ?? "")
      : t[a.clave].replace(" {x}", "");

  const reservar = (c: Clase) =>
    ejecutar(c, () => reservarClase(c.id), () => (esInvitado ? "okReservadaPrueba" : "okReservada"), true);

  const cancelar = (c: Clase) =>
    c.mi_reserva
      ? ejecutar(
          c,
          () => cancelarMiReserva(c.mi_reserva!),
          (devuelta) =>
            esInvitado
              ? devuelta
                ? "okPruebaConservada"
                : "okPruebaPerdida"
              : devuelta
                ? "okDevuelta"
                : "okPerdida",
        )
      : Promise.resolve();

  const unirse = (c: Clase) => ejecutar(c, () => unirseListaEspera(c.id), () => "okEsperaUnido");
  const salir = (c: Clase) => ejecutar(c, () => salirListaEspera(c.id), () => "okEsperaSalido");

  // ---- Tira de días: semanas de lunes a domingo; solo se pueden elegir los días con plazo de reserva ----
  const hoy = datos?.hoy ?? "";
  const ultimo = datos ? sumarDias(datos.hoy, datos.dias) : "";
  const primerLunes = datos ? sumarDias(datos.hoy, -diaSemana(datos.hoy)) : "";
  const numSemanas = datos ? Math.floor((diaSemana(datos.hoy) + datos.dias) / 7) + 1 : 1;
  // Al entrar se enseña hoy; si hoy no hay clases, el primer día que sí tiene.
  const primerDiaConClases = datos && datos.lista.length > 0 ? claveDia(datos.lista[0].empieza_en) : hoy;
  const hayHoy = !!datos && datos.lista.some((c) => claveDia(c.empieza_en) === hoy);
  const diaElegido = dia ?? (diaPedido && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(diaPedido) ? diaPedido : null) ?? (hayHoy ? hoy : primerDiaConClases);
  const semanaActual =
    semana ?? (datos ? Math.floor((new Date(`${diaElegido}T12:00:00Z`).getTime() - new Date(`${primerLunes}T12:00:00Z`).getTime()) / (7 * 86400000)) : 0);
  const diasSemana = datos ? Array.from({ length: 7 }, (_, i) => sumarDias(primerLunes, semanaActual * 7 + i)) : [];
  // La administradora también puede mirar las semanas anteriores.
  const primeraSemana = esAdmin ? -SEMANAS_ATRAS : 0;
  const primerDia = esAdmin && datos ? sumarDias(datos.hoy, -SEMANAS_ATRAS * 7) : hoy;
  const todas = [...(datos?.pasadas ?? []), ...(datos?.lista ?? [])];

  const clasesDelDia = todas.filter(
    (c) => claveDia(c.empieza_en) === diaElegido && (filtro === "todo" || c.servicio === filtro),
  );
  // Si el día elegido no tiene clases, se ofrece saltar al siguiente que sí las tenga.
  const siguienteConClases = todas
    .filter((c) => claveDia(c.empieza_en) > diaElegido && (filtro === "todo" || c.servicio === filtro))
    .map((c) => claveDia(c.empieza_en))
    .sort()[0];
  const etiquetaDia = (() => {
    if (!datos) return "";
    const texto = textoDia(`${diaElegido}T12:00:00Z`, idioma);
    if (diaElegido === hoy) return `${t.hoy} · ${texto}`;
    if (diaElegido === sumarDias(hoy, 1)) return `${t.manana} · ${texto}`;
    return texto;
  })();

  const boton = { minHeight: 44 } as const;

  // ---- Vista de mes: un calendario con los días que tienen clases marcados ----
  const mesVisto = (mesPedido ?? diaElegido).slice(0, 7); // «2026-11»
  const primerDiaMes = `${mesVisto}-01`;
  const diasDelMes = new Date(Date.UTC(Number(mesVisto.slice(0, 4)), Number(mesVisto.slice(5, 7)), 0)).getUTCDate();
  const huecosInicio = datos ? diaSemana(primerDiaMes) : 0;
  const diasConClases = new Set(todas.filter((c) => filtro === "todo" || c.servicio === filtro).map((c) => claveDia(c.empieza_en)));
  const mesAnterior = datos ? sumarDias(primerDiaMes, -1).slice(0, 7) : "";
  const mesSiguiente = datos ? sumarDias(primerDiaMes, diasDelMes).slice(0, 7) : "";
  const nombreMes = !datos ? "" : new Intl.DateTimeFormat(idioma === "en" ? "en" : "es", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${primerDiaMes}T12:00:00Z`));

  return (
    <main className={`${styles.pagina} ${styles.paginaAncha}`}>
      <BarraSuperior izquierda={{ href: "/inicio", texto: "volver" }} />
      <h1 style={{ margin: "12px 0 8px", fontSize: "var(--letra-xl)", fontWeight: 700 }}>{t.navReservar}</h1>

      {datos && esAlumno && datos.restantes !== null && (
        <p className={styles.aviso}>
          {t.tienesClases}: <strong>{datos.restantes}</strong>
        </p>
      )}
      {datos && esAlumno && datos.restantes === null && <p className={styles.aviso}>{t.sinBono}</p>}
      {datos && esInvitado && (
        <p className={styles.aviso}>
          {datos.pruebaGastada ? (
            t.pruebaUsada
          ) : !datos.datosCompletos ? (
            <>
              {t.completaDatos}{" "}
              <Link href="/datos">
                <strong>{t.completarDatos}</strong>
              </Link>
            </>
          ) : (
            t.tienesPrueba
          )}
        </p>
      )}
      {datos && !esAlumno && !esInvitado && datos.rol !== "admin" && (
        <p className={styles.aviso}>{t.soloAlumnosInfo}</p>
      )}
      {aviso && !(aviso.tipo === "error" && aviso.clase) && (
        <div className={aviso.tipo === "error" ? styles.error : styles.aviso} role={aviso.tipo === "error" ? "alert" : "status"}>
          {textoAviso(aviso)}
        </div>
      )}

      {datos === null && <Cargando />}

      {datos && (
        <>
          <PanelFiltros etiqueta={idioma === "en" ? "Filters" : "Filtros"} activos={filtro !== "todo" ? 1 : 0}>
          <div className={estilos.filtros} role="tablist" aria-label={t.filtroTodo}>
            {(
              [
                ["grupal", t.filtroGrupales],
                ["individual", t.filtroPersonal],
                ["taller", idioma === "en" ? "Workshops" : "Talleres"],
                ["todo", t.filtroTodo],
              ] as const
            ).map(([valor, texto]) => (
              <button
                key={valor}
                type="button"
                role="tab"
                aria-selected={filtro === valor}
                className={`${estilos.filtro} ${filtro === valor ? estilos.filtroActivo : ""}`}
                onClick={() => setFiltro(valor)}
              >
                {texto}
              </button>
            ))}
          </div>
          </PanelFiltros>

          <div className={estilos.cabeceraDia}>
            <span className={estilos.etiquetaDia}>{t.diaLabel}</span>
            <strong>{etiquetaDia}</strong>
            <span className={estilos.segmentosVista} role="radiogroup" aria-label={idioma === "en" ? "View" : "Vista"}>
              {(
                [
                  ["semana", idioma === "en" ? "Week" : "Semana"],
                  ["mes", idioma === "en" ? "Month" : "Mes"],
                ] as const
              ).map(([v, texto]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={vista === v}
                  className={`${estilos.segmentoVista} ${vista === v ? estilos.segmentoVistaActivo : ""}`}
                  onClick={() => {
                    setVista(v);
                    setMesPedido(null);
                  }}
                >
                  {texto}
                </button>
              ))}
            </span>
          </div>

          {vista === "semana" ? (
          <div className={estilos.tira}>
            <button
              type="button"
              className={estilos.flecha}
              aria-label={t.semanaAnterior}
              disabled={semanaActual <= primeraSemana}
              onClick={() => setSemana(semanaActual - 1)}
            >
              ‹
            </button>
            <div className={estilos.dias}>
              {diasSemana.map((d, i) => {
                const fuera = d < primerDia || d > ultimo;
                return (
                  <button
                    key={d}
                    type="button"
                    disabled={fuera}
                    className={`${estilos.dia} ${d === diaElegido ? estilos.diaElegido : ""}`}
                    onClick={() => {
                      setDia(d);
                      setConfirmando(null);
                      setVerNombres(null);
                    }}
                  >
                    <span>{LETRAS[idioma][i]}</span>
                    <strong>{Number(d.slice(8))}</strong>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className={estilos.flecha}
              aria-label={t.semanaSiguiente}
              disabled={semanaActual >= numSemanas - 1}
              onClick={() => setSemana(semanaActual + 1)}
            >
              ›
            </button>
          </div>
          ) : (
          <div className={estilos.mes}>
            <div className={estilos.mesCabecera}>
              <button
                type="button"
                className={estilos.flecha}
                aria-label={idioma === "en" ? "Previous month" : "Mes anterior"}
                disabled={mesVisto <= primerDia.slice(0, 7)}
                onClick={() => setMesPedido(mesAnterior)}
              >
                ‹
              </button>
              <strong className={estilos.mesNombre}>{nombreMes}</strong>
              <button
                type="button"
                className={estilos.flecha}
                aria-label={idioma === "en" ? "Next month" : "Mes siguiente"}
                disabled={mesVisto >= ultimo.slice(0, 7)}
                onClick={() => setMesPedido(mesSiguiente)}
              >
                ›
              </button>
            </div>
            <div className={estilos.mesRejilla}>
              {LETRAS[idioma].map((l, i) => (
                <span key={`l${i}`} className={estilos.mesLetra}>
                  {l}
                </span>
              ))}
              {Array.from({ length: huecosInicio }, (_, i) => (
                <span key={`h${i}`} />
              ))}
              {Array.from({ length: diasDelMes }, (_, i) => {
                const d = `${mesVisto}-${String(i + 1).padStart(2, "0")}`;
                const fuera = d < primerDia || d > ultimo;
                return (
                  <button
                    key={d}
                    type="button"
                    disabled={fuera}
                    className={`${estilos.mesDia} ${d === diaElegido ? estilos.diaElegido : ""} ${d === hoy ? estilos.mesHoy : ""}`}
                    onClick={() => {
                      setDia(d);
                      setConfirmando(null);
                      setVerNombres(null);
                    }}
                  >
                    <strong>{i + 1}</strong>
                    {diasConClases.has(d) && <span className={estilos.mesPunto} aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>
          )}

          {clasesDelDia.length > 1 && (
            <div className={estilos.horas}>
              {clasesDelDia.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => document.getElementById(`clase-${c.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}
                >
                  {textoHora(c.empieza_en)}
                </button>
              ))}
            </div>
          )}

          {clasesDelDia.length === 0 && <p className={styles.aviso}>{filtro === "todo" ? t.sinClasesDia : t.sinClasesFiltro}</p>}
          {clasesDelDia.length === 0 && siguienteConClases && (
            <button
              type="button"
              className={estilos.filtro}
              onClick={() => {
                setDia(siguienteConClases);
                setSemana(Math.floor((new Date(`${siguienteConClases}T12:00:00Z`).getTime() - new Date(`${primerLunes}T12:00:00Z`).getTime()) / (7 * 86400000)));
                setConfirmando(null);
                setVerNombres(null);
              }}
            >
              {t.verSiguienteDia} · {textoDia(`${siguienteConClases}T12:00:00Z`, idioma)}
            </button>
          )}

          {clasesDelDia.map((c) => {
            const cancelada = c.estado === "cancelada";
            const completa = c.ocupadas >= c.plazas;
            const libres = Math.max(c.plazas - c.ocupadas, 0);
            const pruebaLibres = Math.max(Math.min(c.plazas_prueba, c.plazas) - c.ocupadas_prueba, 0);
            const puedeProbar = !!datos && esInvitado && datos.datosCompletos && !datos.pruebaGastada;
            const cuadrados = Array.from({ length: c.plazas }, (_, i) => i);
            const personal = c.servicio === "individual" && !esAdmin; // la administradora ve todos los huecos también en las personales
            // Se ve, pero solo se reserva lo contratado (la administradora no reserva).
            const noIncluida = !c.incluido && datos.rol !== "admin";

            return (
              <section
                key={c.id}
                id={`clase-${c.id}`}
                className={`${estilos.tarjeta} ${cancelada ? estilos.cancelada : ""} ${noIncluida && !c.mi_reserva ? estilos.noIncluida : ""}`}
              >
                <div className={estilos.titulo}>
                  <h2>{tr(c.tipo)}</h2>
                  <span className={estilos.hora}>{textoHora(c.empieza_en)}</span>
                </div>
                <div className={estilos.profe}>
                  <Avatar nombre={coaches[c.id]?.nombre ?? profe?.nombre ?? "Miriam"} url={coaches[c.id] ? coaches[c.id].foto : profe?.foto} tamano={28} />
                  <span>{coaches[c.id]?.nombre ?? profe?.nombre ?? "Miriam"}</span>
                  {cancelada && <strong className={estilos.etiquetaCancelada}>{t.cancelada}</strong>}
                  <button type="button" className={estilos.saberMas} onClick={() => setSaberMas(c.tipo)}>
                    {t.saberMasLink}
                  </button>
                </div>

                {c.servicio === "taller" && extras[c.id] && (
                  <DatosTaller taller={{ nombre: tr(c.tipo), empieza_en: c.empieza_en, duracion_min: c.duracion_min, ...extras[c.id] }} idioma={idioma} />
                )}

                {!cancelada && personal && (
                  <p className={estilos.plazas}>{completa ? t.huecoOcupado : t.huecoLibre}</p>
                )}

                {/* Quien está de prueba solo ve cuántas plazas de prueba quedan, no las plazas de la clase. */}
                {!cancelada && !personal && esInvitado && (
                  <>
                    <div className={estilos.cuadrados} aria-hidden="true">
                      {Array.from({ length: completa ? 0 : pruebaLibres }, (_, i) => (
                        <span key={i} className={`${estilos.cuadrado} ${estilos.libre}`} />
                      ))}
                    </div>
                    <p className={estilos.plazas}>
                      {completa || pruebaLibres === 0
                        ? t.sinPlazasPrueba
                        : `${pruebaLibres} ${pruebaLibres === 1 ? t.pruebaLibre : t.pruebaLibres}`}
                    </p>
                  </>
                )}

                {!cancelada && !personal && !esInvitado && (
                  <>
                    <button
                      type="button"
                      className={estilos.cuadrados}
                      onClick={() => {
                        // La administradora y el coach de la clase abren la lista de quien está apuntado; el resto, solo los nombres.
                        if (esAdmin || (yo.esCoach && coaches[c.id]?.coachId === yo.id)) {
                          if (c.ocupadas > 0) setListaClase(c.id);
                        } else if (veApuntados && c.apuntados.length > 0) setVerNombres(verNombres === c.id ? null : c.id);
                      }}
                      aria-label={t.apuntadosLabel}
                    >
                      {cuadrados.map((i) => {
                        if (veApuntados && c.apuntados_ids[i]) {
                          const id = c.apuntados_ids[i];
                          return (
                            <span
                              key={i}
                              className={`${estilos.cuadrado} ${avisosApuntados[id] === "pendiente" ? estilos.avisoPago : avisosApuntados[id] === "prueba" ? estilos.avisoPrueba : ""}`}
                              title={`${c.apuntados[i]}${avisosApuntados[id] === "pendiente" ? " · pago pendiente" : avisosApuntados[id] === "prueba" ? " · invitado/a en prueba" : ""}`}
                            >
                              {fotos[id] ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={fotos[id]} alt={c.apuntados[i]} />
                              ) : (
                                <span className={estilos.iniciales}>{(c.apuntados[i] ?? "?").slice(0, 1)}</span>
                              )}
                            </span>
                          );
                        }
                        return (
                          <span
                            key={i}
                            className={`${estilos.cuadrado} ${i < c.ocupadas ? estilos.ocupado : estilos.libre}`}
                          />
                        );
                      })}
                    </button>

                    {c.apuntados_ids.some((id) => avisosApuntados[id]) && (
                      <p className={estilos.leyendaAvisos}>
                        {c.apuntados_ids.some((id) => avisosApuntados[id] === "pendiente") && <span className={estilos.puntoRojo}>Pago pendiente</span>}
                        {c.apuntados_ids.some((id) => avisosApuntados[id] === "prueba") && <span className={estilos.puntoNaranja}>Invitado/a en prueba</span>}
                      </p>
                    )}

                    {verNombres === c.id && veApuntados && (
                      <p className={estilos.nombres}>
                        {t.apuntadosLabel}: {c.apuntados.join(", ")}
                      </p>
                    )}

                    <p className={estilos.plazas}>
                      {libres} {libres === 1 ? t.libre : t.libres} · {c.ocupadas}/{c.plazas} {t.plazasTotales}
                      {c.hay_espera > 0 && ` · ${t.listaEspera}: ${c.hay_espera}`}
                      {c.creditos > 1 && ` · ${idioma === "en" ? "uses" : "gasta"} ${c.creditos} ${idioma === "en" ? "credits" : "clases"}`}
                    </p>

                    {(canceladas[c.id] ?? []).length > 0 && (
                      <div className={estilos.canceladas}>
                        {([true, false] as const).map((tarde) => {
                          const grupo = (canceladas[c.id] ?? []).filter((x) => x.tarde === tarde);
                          if (grupo.length === 0) return null;
                          const explicacion = tarde
                            ? idioma === "en" ? "Cancelled late: the class counts for them" : "Cancelaron tarde: la clase les cuenta"
                            : idioma === "en" ? "Cancelled in time: the class is not counted" : "Cancelaron a tiempo: la clase no les cuenta";
                          return (
                            <span key={String(tarde)} className={estilos.grupoCanceladas} title={explicacion}>
                              <span className={estilos.iconoCancelada} aria-label={explicacion} role="img">
                                {tarde ? <Icono nombre="cerrar" tamano={16} /> : <IconoPapelera />}
                              </span>
                              {grupo.map((x, n) => (
                                <span key={`${x.userId}-${n}`} className={estilos.miniCuadrado} title={x.nombre}>
                                  {fotos[x.userId] ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={fotos[x.userId]} alt={x.nombre} />
                                  ) : (
                                    <span className={estilos.iniciales}>{x.nombre.slice(0, 1)}</span>
                                  )}
                                </span>
                              ))}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}

                {!cancelada && (
                  <div className={estilos.pie}>
                    <div className={estilos.acciones}>
                      {/* Ya tiene reserva */}
                      {c.mi_reserva && confirmando !== c.id && (
                        <>
                          <span className={styles.ayuda}>✓ {t.reservada}</span>
                          <button
                            className={`${styles.boton} ${styles.botonSecundario}`}
                            style={boton}
                            disabled={trabajando === c.id}
                            onClick={() => setConfirmando(c.id)}
                          >
                            {t.cancelarReserva}
                          </button>
                        </>
                      )}

                      {/* Lo que no tiene contratado se ve, pero no se puede reservar */}
                      {!c.mi_reserva && noIncluida && <span className={styles.ayuda}>{t.noIncluido}</span>}

                      {/* Alumno sin reserva */}
                      {!c.mi_reserva && esAlumno && c.incluido && (
                        <>
                          {completa && !c.en_espera && !datos.sinEspera.includes(c.tipo) && (
                            <button className={styles.boton} style={boton} disabled={trabajando === c.id} onClick={() => unirse(c)}>
                              {trabajando === c.id ? t.cargando : t.unirseEspera}
                            </button>
                          )}
                          {completa && c.en_espera && (
                            <>
                              <span className={styles.ayuda}>
                                {t.enListaEspera} · {t.posicion} {c.posicion}
                              </span>
                              <button
                                className={`${styles.boton} ${styles.botonSecundario}`}
                                style={boton}
                                disabled={trabajando === c.id}
                                onClick={() => salir(c)}
                              >
                                {t.salirEspera}
                              </button>
                            </>
                          )}
                          {!completa && c.prioridad && !c.en_espera && <span className={styles.ayuda}>{t.plazaParaEspera}</span>}
                          {!completa && (!c.prioridad || c.en_espera) && (
                            <>
                              {c.prioridad && c.en_espera && (
                                <span className={styles.ayuda}>
                                  <strong>{t.hayPlaza}</strong>
                                </span>
                              )}
                              <button className={styles.boton} style={boton} disabled={trabajando === c.id} onClick={() => reservar(c)}>
                                {trabajando === c.id ? t.cargando : c.prioridad && c.en_espera ? t.confirmarPlaza : t.reservar}
                              </button>
                            </>
                          )}
                        </>
                      )}

                      {/* Invitado sin reserva */}
                      {!c.mi_reserva && puedeProbar && c.incluido && (
                        <>
                          {completa ? (
                            <span className={styles.ayuda}>{t.completa}</span>
                          ) : pruebaLibres === 0 ? (
                            <span className={styles.ayuda}>{t.sinPlazasPrueba}</span>
                          ) : c.prioridad ? (
                            <span className={styles.ayuda}>{t.plazaParaEspera}</span>
                          ) : (
                            <button className={styles.boton} style={boton} disabled={trabajando === c.id} onClick={() => reservar(c)}>
                              {trabajando === c.id ? t.cargando : t.reservarPrueba}
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* Si no se puede reservar o apuntarse, el motivo sale aquí, en la tarjeta de esa clase */}
                {aviso?.tipo === "error" && aviso.clase?.id === c.id && (
                  <div className={styles.error} role="alert" style={{ margin: "0 16px 14px", padding: "10px 12px", borderRadius: 10, background: "rgba(194, 54, 43, 0.1)" }}>
                    {textoAviso(aviso)}
                  </div>
                )}

                {(esAdmin || (yo.esCoach && coaches[c.id]?.coachId === yo.id)) && !cancelada && !datos.pasadas.some((p) => p.id === c.id) && (
                  <CancelarClaseAdmin sesionId={c.id} personas={c.ocupadas} alTerminar={cargar} accion={esAdmin ? undefined : cancelarClaseCoach} />
                )}

                {confirmando === c.id && (
                  <div className={styles.aviso} role="alert">
                    <p style={{ margin: "0 0 10px" }}>
                      {esInvitado
                        ? c.tarde
                          ? t.confirmaPierdePrueba.replace("{h}", String(c.horasCancelacion))
                          : t.confirmaConservaPrueba
                        : c.tarde
                          ? t.confirmaPierde.replace("{h}", String(c.horasCancelacion))
                          : t.confirmaDevuelve}
                    </p>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button className={styles.boton} style={boton} onClick={() => cancelar(c)}>
                        {t.confirmar}
                      </button>
                      <button className={`${styles.boton} ${styles.botonSecundario}`} style={boton} onClick={() => setConfirmando(null)}>
                        {t.noCancelar}
                      </button>
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </>
      )}

      {listaClase && todas.find((c) => c.id === listaClase) && (
        <ListaApuntados clase={todas.find((c) => c.id === listaClase)!} fotos={fotos} soloCoach={!esAdmin} alCerrar={() => setListaClase(null)} />
      )}

      {saberMas && (
        <SaberMas
          titulo={tr(saberMas)}
          descripcion={(idioma === "en" ? descripciones[saberMas]?.en : null) || descripciones[saberMas]?.es || null}
          idioma={idioma}
          alCerrar={() => setSaberMas(null)}
        />
      )}

      {confirmada && (
        <ReservaConfirmada
          clase={confirmada}
          idioma={idioma}
          alVer={() => router.push("/clases/mis-reservas")}
          alVolver={() => setConfirmada(null)}
        />
      )}
    </main>
  );
}

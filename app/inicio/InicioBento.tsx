"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Avatar from "../Avatar";
import Cargando from "../Cargando";
import { type AvisosInicio, type ResumenAdmin } from "./accionesAdmin";
import { cambiarTareaInicio, obtenerCifrasPeriodo, obtenerDetalleMetrica, obtenerTodoInicioBento, type DatosInicioBento, type LineaDetalle, type SeriesBento, type CifrasPeriodo, type TareaInicio } from "./accionesBento";

const ChatPersona = dynamic(() => import("../admin/usuarios/[id]/ChatPersona"), { ssr: false });

// Caché en memoria de sesión (Stale-While-Revalidate): volver a Inicio pinta en 0 ms y refresca en segundo plano.
let cacheInicioBento: DatosInicioBento | null = null;
import CalendarioRango from "./CalendarioRango";
import { dibujarColumnas, dibujarLineas, type SerieGrafica } from "./graficasBento";
import IconoBento, { type NombreIconoBento } from "./IconoBento";
import s from "./bento.module.css";

// Inicio de la administradora: tareas del día, indicadores, alumnos por servicio, cumpleaños, bonos y gráficas, todo con datos reales.

type Clave = "cobrado" | "medio" | "altas" | "perdidas" | "retencion";
type ClaveSerie = Clave | "formularios";
type Metrica = { k: Clave; t: string; ico: NombreIconoBento; unidad: string; f: (n: number) => string; subeBueno: boolean; exp: string };

const num = (n: number, dec = 0) => n.toLocaleString("es-ES", { minimumFractionDigits: dec, maximumFractionDigits: dec });
const eur = (n: number) => `${num(n)} €`;
const entero = (n: number) => num(n);
const porc = (n: number) => `${num(n)} %`;

const METRICAS: Metrica[] = [
  { k: "cobrado", t: "Cobrado", ico: "euro", unidad: "el dinero que ha entrado cada mes (€)", f: eur, subeBueno: true, exp: "Dinero cobrado en el mes: la suma de los pagos cobrados, menos las devoluciones que se hayan hecho." },
  { k: "medio", t: "Pago medio", ico: "receipt", unidad: "lo que paga de media cada persona (€)", f: eur, subeBueno: true, exp: "Importe medio de cada pago cobrado en el mes: el dinero cobrado dividido entre el número de pagos." },
  { k: "altas", t: "Altas nuevas", ico: "altas", unidad: "personas que empiezan cada mes", f: entero, subeBueno: true, exp: "Personas que han empezado este mes, es decir, las que han contratado su primer bono." },
  { k: "retencion", t: "Retención", ico: "corazon", unidad: "% que sigue al acabar el mes", f: porc, subeBueno: true, exp: "De las personas que tenían un bono en marcha al empezar el mes, las que siguen teniéndolo al acabar." },
  { k: "perdidas", t: "Perdidas", ico: "perdidas", unidad: "personas que dejan de venir cada mes", f: entero, subeBueno: false, exp: "Personas cuyo bono terminó este mes y no tienen otro en marcha. Es aproximado: se calcula con el historial de los bonos." },
];
const PRINCIPALES: Clave[] = ["cobrado", "altas", "retencion", "perdidas"];
const COL = ["var(--c1)", "var(--c2)", "var(--c3)"];

const primerNombre = (n: string) => n.trim().split(/\s+/)[0] ?? n;
const iniciales = (n: string) => {
  const p = n.trim().split(/\s+/).filter(Boolean);
  if (p.length === 0) return "?";
  return ((p[0][0] ?? "") + (p.length > 1 ? (p[1][0] ?? "") : (p[0][1] ?? ""))).toUpperCase();
};
const cuandoCorto = (n: number) => (n <= 0 ? "hoy" : n === 1 ? "mañana" : `en ${n} días`);
const caduca = (n: number) => (n <= 0 ? "caduca hoy" : n === 1 ? "caduca mañana" : `caduca en ${n} días`);
const cuandoTxt = (n: number) => (n === 0 ? "Hoy" : n === 1 ? "Mañana" : n > 1 ? `En ${n} días` : `Hace ${-n} días`);
const bisiesto = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

function Circulo({ nombre, url, t }: { nombre: string; url?: string | null; t: number }) {
  const estilo: CSSProperties = { width: t, height: t, fontSize: t * 0.36, ...(url ? { backgroundImage: `url("${url}")` } : {}) };
  return (
    <span className={s.circ} style={estilo} role={url ? "img" : undefined} aria-label={nombre}>
      {url ? "" : iniciales(nombre)}
    </span>
  );
}

const Flecha = ({ sube }: { sube: boolean }) => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {sube ? <path d="M12 19V5M6 11l6-6 6 6" /> : <path d="M12 5v14M6 13l6 6 6-6" />}
  </svg>
);

// Cambio frente al mes anterior: verde si mejora, rojo si empeora (al revés cuando subir es malo); sin color si no cambia.
function Delta({ actual, anterior, subeBueno }: { actual: number; anterior: number; subeBueno: boolean }) {
  if (anterior <= 0) return <span>—</span>; // sin datos del mes anterior no hay con qué comparar
  const pct = Math.round(((actual - anterior) / anterior) * 100);
  if (pct === 0) return <span className={s.delta}>0 %</span>;
  const sube = pct > 0;
  const bueno = sube === subeBueno;
  return (
    <span className={`${s.delta} ${bueno ? s.up : s.down}`}>
      {sube ? "+" : ""}
      {pct} % <Flecha sube={sube} />
    </span>
  );
}

// Número que sube desde cero al aparecer.
function Cifra({ valor, f }: { valor: number; f: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.textContent = f(valor);
      return;
    }
    const t0 = performance.now();
    let id = 0;
    const paso = (t: number) => {
      const u = Math.min(1, (t - t0) / 900);
      el.textContent = f(valor * (1 - Math.pow(1 - u, 3)));
      if (u < 1) id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, [valor, f]);
  return <span ref={ref}>{f(valor)}</span>;
}

// Gráfica de líneas o de columnas. Se anima al aparecer y al cambiar de gráfica, pero no al cambiar el ancho de la pantalla.
function Grafica({ meses, series, f, modo, alto = 230 }: { meses: string[]; series: SerieGrafica[]; f: (n: number) => string; modo: "lineas" | "columnas"; alto?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const pintar = (animar: boolean) => (modo === "lineas" ? dibujarLineas(el, meses, series, f, { alto, animar }) : dibujarColumnas(el, meses, series, f, { alto }));
    // Si aún no se ve (p. ej. dentro de la ventana de detalle, que se abre justo después), se pinta con animación en cuanto tenga ancho.
    let ancho = el.clientWidth;
    if (ancho > 0) pintar(true);
    let q = 0;
    const ro = new ResizeObserver(() => {
      if (q) return;
      q = requestAnimationFrame(() => {
        q = 0;
        if (el.clientWidth > 0 && ancho === 0) {
          ancho = el.clientWidth;
          pintar(true);
        } else if (Math.abs(el.clientWidth - ancho) > 2) {
          ancho = el.clientWidth;
          pintar(false);
        }
      });
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (q) cancelAnimationFrame(q);
    };
  }, [meses, series, f, modo, alto]);
  return <div ref={ref} className={s.grafico} />;
}

function Alternar({ modo, onCambio }: { modo: "lineas" | "columnas"; onCambio: (m: "lineas" | "columnas") => void }) {
  return (
    <div className={s.modo} role="group" aria-label="Tipo de gráfica">
      <button type="button" aria-pressed={modo === "lineas"} onClick={() => onCambio("lineas")}>
        <IconoBento n="lineas" s={16} />
        Líneas
      </button>
      <button type="button" aria-pressed={modo === "columnas"} onClick={() => onCambio("columnas")}>
        <IconoBento n="columnas" s={16} />
        Columnas
      </button>
    </div>
  );
}

type ItemAro = { n: string; v: number };
// Anillo con el reparto por servicio; al pasar el ratón por un trozo o una etiqueta se resalta y cambia el centro.
function Aro({ items, centro, sub, listo }: { items: ItemAro[]; centro: string; sub: string; listo: boolean }) {
  const [sobre, setSobre] = useState<number | null>(null);
  const r = 50;
  const L = 2 * Math.PI * r;
  const suma = items.reduce((a, x) => a + x.v, 0);
  const largos = items.map((it) => (suma > 0 ? (it.v / suma) * L : 0));
  const desplazos = largos.map((_, i) => -largos.slice(0, i).reduce((a, b) => a + b, 0));
  return (
    <div className={s.anillo}>
      <div className={s.rw}>
        <svg viewBox="0 0 130 130" aria-hidden="true">
          <circle cx="65" cy="65" r={r} stroke="var(--suave)" style={{ cursor: "default" }} />
          {items.map((it, i) => {
            const largo = largos[i];
            const desp = desplazos[i];
            if (largo <= 0) return null;
            return (
              <circle
                key={it.n}
                className={sobre === i ? s.on : ""}
                cx="65"
                cy="65"
                r={r}
                stroke={COL[i % 3]}
                strokeDashoffset={desp}
                style={{ strokeDasharray: listo ? `${Math.max(0, largo - 3)} ${L}` : `0 ${L}`, ["--d" as string]: `${i * 140}ms` }}
                onMouseEnter={() => setSobre(i)}
                onMouseLeave={() => setSobre(null)}
              />
            );
          })}
        </svg>
        <div className={s.cen}>
          <b>{sobre !== null ? num(items[sobre].v) : centro}</b>
          <span>{sobre !== null ? items[sobre].n.toLowerCase() : sub}</span>
        </div>
      </div>
      <div className={s.chips}>
        {items.map((it, i) => (
          <span key={it.n} className={`${s.chip} ${sobre === i ? s.on : ""}`} onMouseEnter={() => setSobre(i)} onMouseLeave={() => setSobre(null)}>
            <i style={{ background: COL[i % 3] }} />
            <span>{it.n}</span>
            <b className={s.cn}>{num(it.v)}</b>
          </span>
        ))}
      </div>
    </div>
  );
}

type Tarea = { clave: string; ico: NombreIconoBento; t: string; sub: string; boton: string; href?: string; chat?: { id: string; nombre: string; texto: string }; realId?: string; atrasada?: boolean };
type ChatAbierto = { id: string; nombre: string; texto: string; clave?: string; n: number; x?: number; y?: number };

// Los avisos propios del Inicio (cumpleaños, bonos, pagos) no son tareas de la lista de Tareas: lo que marques como hecho se recuerda en este navegador durante el día.
const CLAVE_LOCAL = "inicio-avisos-hechos";
function leerHechasLocales(): Set<string> {
  try {
    const o = JSON.parse(localStorage.getItem(CLAVE_LOCAL) ?? "{}") as { dia?: string; claves?: string[] };
    return o.dia === new Date().toDateString() ? new Set(o.claves ?? []) : new Set();
  } catch {
    return new Set();
  }
}
function guardarHechasLocales(c: Set<string>) {
  try {
    localStorage.setItem(CLAVE_LOCAL, JSON.stringify({ dia: new Date().toDateString(), claves: [...c] }));
  } catch {
    /* sin almacenamiento: no se recuerda, pero sigue funcionando */
  }
}
const tareaReal = (t: TareaInicio, atrasada: boolean): Tarea => ({
  clave: `tarea-${t.id}`,
  realId: t.id,
  atrasada,
  ico: "lista",
  t: t.texto,
  sub: `${atrasada ? "Atrasada · " : ""}${t.nombre}`,
  boton: "Enviar mensaje",
  chat: { id: t.userId, nombre: t.nombre, texto: `Hola ${primerNombre(t.nombre)}, ` },
});

const eurLinea = (n: number) => `${num(n, Number.isInteger(n) ? 0 : 2)} €`;
const fechaLinea = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short", timeZone: "Europe/Madrid" });

// Dos iconos para cambiar entre calendario y lista (esquina de una tarjeta).
function ConmutaVista({ valor, cambiar }: { valor: "calendario" | "lista"; cambiar: (v: "calendario" | "lista") => void }) {
  return (
    <div className={`${s.conmuta} ${s.esquina}`} role="group" aria-label="Cómo verlo">
      <button type="button" aria-pressed={valor === "calendario"} aria-label="Ver en calendario" title="Calendario" onClick={() => cambiar("calendario")}>
        <IconoBento n="cal" s={16} />
      </button>
      <button type="button" aria-pressed={valor === "lista"} aria-label="Ver en lista" title="Lista" onClick={() => cambiar("lista")}>
        <IconoBento n="lista" s={16} />
      </button>
    </div>
  );
}

// Calendario de los bonos que caducan: los días con punto son los que se acaba algún bono.
function CalendarioBonos({ caducan, hoy, fotos }: { caducan: AvisosInicio["caducan"]; hoy: Date; fotos: Record<string, string> }) {
  const [cal, setCal] = useState({ y: hoy.getFullYear(), m: hoy.getMonth() });
  const [dia, setDia] = useState<number | null>(null);
  const inicioHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const porDia = new Map<number, AvisosInicio["caducan"]>();
  for (const b of caducan) {
    const d = new Date(inicioHoy.getFullYear(), inicioHoy.getMonth(), inicioHoy.getDate() + b.faltan);
    if (d.getFullYear() === cal.y && d.getMonth() === cal.m) porDia.set(d.getDate(), [...(porDia.get(d.getDate()) ?? []), b]);
  }
  const primero = new Date(cal.y, cal.m, 1);
  const vacios = (primero.getDay() + 6) % 7;
  const ndias = new Date(cal.y, cal.m + 1, 0).getDate();
  const mesTxt = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric" }).format(primero);
  const esHoy = (d: number) => cal.y === hoy.getFullYear() && cal.m === hoy.getMonth() && d === hoy.getDate();
  const delDia = dia !== null ? (porDia.get(dia) ?? []) : [];
  const mover = (n: number) => {
    setDia(null);
    setCal((c) => {
      const d = new Date(c.y, c.m + n, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  };
  return (
    <div>
      <div className={s.cabCal}>
        <span className={s.mes}>{mesTxt}</span>
        <span className={s.nav}>
          <button type="button" aria-label="Mes anterior" onClick={() => mover(-1)}>
            <IconoBento n="izq" s={16} />
          </button>
          <button type="button" aria-label="Mes siguiente" onClick={() => mover(1)}>
            <IconoBento n="der" s={16} />
          </button>
        </span>
      </div>
      <div className={s.sem}>
        {["L", "M", "X", "J", "V", "S", "D"].map((x) => (
          <span key={x}>{x}</span>
        ))}
      </div>
      <div className={s.dias7}>
        {Array.from({ length: 42 }, (_, i) => {
          const d = i - vacios + 1;
          if (d < 1 || d > ndias) return <span key={i} className={`${s.dia} ${s.f}`} />;
          return porDia.has(d) ? (
            <button key={i} type="button" className={`${s.dia} ${s.cum} ${esHoy(d) ? s.hoy : ""}`} aria-label={`Se acaba algún bono el ${d}`} aria-pressed={dia === d} onClick={() => setDia(dia === d ? null : d)}>
              {d}
            </button>
          ) : (
            <span key={i} className={`${s.dia} ${esHoy(d) ? s.hoy : ""}`}>
              {d}
            </span>
          );
        })}
      </div>
      {dia === null && <p className={s.peq}>{caducan.length === 0 ? "No se acaba ningún bono pronto." : "Los puntos marcan los días en que se acaba algún bono. Pulsa un día para verlos."}</p>}
      {delDia.map((b, i) => (
        <Link key={`${b.userId}-${i}`} href={`/admin/usuarios/${b.userId}`} className={s.cad}>
          <Circulo nombre={b.nombre} url={fotos[b.userId]} t={38} />
          <div className={s.tx}>
            <b style={{ fontWeight: 600 }}>{b.nombre}</b>
            <small>{b.tarifa}</small>
          </div>
        </Link>
      ))}
    </div>
  );
}

export default function InicioBento({ nombre, foto, frase, saludo, accion }: { nombre: string; foto: string | null; frase: string; saludo: string; accion?: ReactNode }) {
  const [resumen, setResumen] = useState<ResumenAdmin | null>(() => cacheInicioBento?.resumen ?? null);
  const [series, setSeries] = useState<SeriesBento | null>(() => cacheInicioBento?.series ?? null);
  const [avisos, setAvisos] = useState<AvisosInicio | null>(() => cacheInicioBento?.avisos ?? null);
  const [fallo, setFallo] = useState(false);
  const [fotos, setFotos] = useState<Record<string, string>>(() => cacheInicioBento?.fotos ?? {});
  const [listo, setListo] = useState(() => !!cacheInicioBento);

  const [sel, setSel] = useState<Clave>("cobrado");
  const [atras, setAtras] = useState(0); // qué mes enseñan las cifras: 0 = este mes, 1 = el anterior…
  // Periodo elegido en el calendario (si lo hay, manda sobre «este mes / mes anterior»).
  const [periodo, setPeriodo] = useState<{ desde: string; hasta: string; datos: { actual: CifrasPeriodo; anterior: CifrasPeriodo } | null } | null>(null);
  const elegirPeriodo = (desde: string, hasta: string) => {
    setPeriodo({ desde, hasta, datos: null });
    obtenerCifrasPeriodo(desde, hasta).then((datos) => setPeriodo((p) => (p && p.desde === desde && p.hasta === hasta ? { ...p, datos } : p)));
  };
  const [modo, setModo] = useState<"lineas" | "columnas">("lineas");
  const [modoWeb, setModoWeb] = useState<"lineas" | "columnas">("lineas");
  const [detalle, setDetalle] = useState<Clave | null>(null);
  const [vistaDet, setVistaDet] = useState<"grafica" | "datos">("grafica"); // en el pop-up: gráfica o lista de datos
  const [lineas, setLineas] = useState<LineaDetalle[] | null>(null);
  const [webSel, setWebSel] = useState("todas"); // web elegida en «Visitas y formularios»
  const [vistaCum, setVistaCum] = useState<"calendario" | "lista">("calendario");
  const [vistaBon, setVistaBon] = useState<"calendario" | "lista">("lista");
  const [hechas, setHechas] = useState<Set<string>>(() => (typeof window === "undefined" ? new Set() : leerHechasLocales())); // avisos propios del Inicio
  const [hechasReales, setHechasReales] = useState<Set<string>>(new Set()); // tareas de la lista de Tareas completadas desde aquí
  const [tareasReales, setTareasReales] = useState<{ hoy: TareaInicio[]; atrasadas: TareaInicio[] } | null>(() => cacheInicioBento?.tareas ?? null);
  const [verAtrasadas, setVerAtrasadas] = useState(false);
  const [todosBonos, setTodosBonos] = useState(false);
  const [chat, setChat] = useState<ChatAbierto | null>(null);
  const hoy = useMemo(() => new Date(), []);
  const [cal, setCal] = useState({ y: hoy.getFullYear(), m: hoy.getMonth() });
  const [dia, setDia] = useState<number | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  const tarjetaCum = useRef<HTMLElement>(null);
  const ventanaChat = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let vivo = true;
    obtenerTodoInicioBento()
      .then((datos) => {
        cacheInicioBento = datos;
        if (!vivo) return;
        setResumen(datos.resumen);
        setSeries(datos.series);
        setAvisos(datos.avisos);
        setTareasReales(datos.tareas);
        setFotos(datos.fotos);
        setFallo(false);
      })
      .catch(() => {
        if (vivo && !cacheInicioBento) setFallo(true);
      });
    return () => {
      vivo = false;
    };
  }, []);

  // Las animaciones de entrada (anillos, barras) arrancan cuando ya está todo pintado.
  const cargado = !!resumen && !!series;
  useEffect(() => {
    if (!cargado) return;
    const a = requestAnimationFrame(() => requestAnimationFrame(() => setListo(true)));
    return () => cancelAnimationFrame(a);
  }, [cargado]);

  // Lista de lo que hay detrás de la cifra (pagos, altas o pérdidas) del mes o periodo elegido.
  useEffect(() => {
    if (!detalle || vistaDet !== "datos" || (detalle !== "cobrado" && detalle !== "altas" && detalle !== "perdidas")) return;
    let vivo = true;
    const dos = (n: number) => String(n).padStart(2, "0");
    const dia = (d: Date) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
    const ini = new Date(hoy.getFullYear(), hoy.getMonth() - atras, 1);
    const fin = new Date(hoy.getFullYear(), hoy.getMonth() - atras + 1, 0);
    const desde = periodo ? periodo.desde : dia(ini);
    const hasta = periodo ? periodo.hasta : dia(fin);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLineas(null);
    obtenerDetalleMetrica(detalle, desde, hasta)
      .then((l) => vivo && setLineas(l))
      .catch(() => vivo && setLineas([]));
    return () => {
      vivo = false;
    };
  }, [detalle, vistaDet, periodo, atras, hoy]);

  // Ventana con el detalle de un indicador.
  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (detalle && !d.open) d.showModal();
    if (!detalle && d.open) d.close();
  }, [detalle]);

  // Pulsar fuera de la tarjeta de cumpleaños (y fuera del chat) vuelve al calendario; Esc cierra el chat.
  useEffect(() => {
    if (dia === null && !chat) return;
    const fuera = (e: MouseEvent) => {
      const t = e.target as Node;
      if (dia !== null && !tarjetaCum.current?.contains(t) && !ventanaChat.current?.contains(t)) {
        setDia(null);
        setChat(null);
      }
    };
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setChat(null);
    document.addEventListener("click", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("click", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [dia, chat]);

  const metrica = (k: Clave) => METRICAS.find((m) => m.k === k) as Metrica;
  const serieDe = (k: ClaveSerie): SerieGrafica[] =>
    series ? [{ n: "Este año", d: series[k].d, c: "var(--acento)" }, { n: "Año anterior", d: series[k].p, c: "var(--sec)", dash: true }] : [];
  const seriesSel = useMemo(() => serieDe(sel), [series, sel]); // eslint-disable-line react-hooks/exhaustive-deps
  const seriesDet = useMemo(() => (detalle ? serieDe(detalle) : []), [series, detalle]); // eslint-disable-line react-hooks/exhaustive-deps
  const seriesWeb = useMemo<SerieGrafica[]>(() => {
    const w = series?.porWeb?.[webSel] ?? series?.porWeb?.todas;
    if (!w) return [];
    return [
      { n: "Visitas a la web", d: w.visitas, c: "var(--sec)" },
      { n: "Formularios enviados", d: w.formularios, c: "var(--acento)" },
    ];
  }, [series, webSel]);

  // Marca una tarea como hecha (o pendiente). Las de la lista de Tareas se guardan allí, así que también salen hechas en esa pestaña.
  function marcar(t: Tarea, hecha: boolean) {
    if (t.realId) {
      const id = t.realId;
      const poner = (h: Set<string>, si: boolean) => {
        const n = new Set(h);
        if (si) n.add(id);
        else n.delete(id);
        return n;
      };
      setHechasReales((h) => poner(h, hecha));
      const deshacer = () => setHechasReales((h) => poner(h, !hecha));
      cambiarTareaInicio(id, hecha).then((ok) => !ok && deshacer()).catch(deshacer);
    } else {
      const n = new Set(hechas);
      if (hecha) n.add(t.clave);
      else n.delete(t.clave);
      setHechas(n);
      guardarHechasLocales(n);
    }
  }

  function abrirChat(c: { id: string; nombre: string; texto: string; clave?: string }, ancla: HTMLElement) {
    const movil = matchMedia("(max-width: 759px)").matches;
    let x: number | undefined;
    let y: number | undefined;
    if (!movil) {
      const r = ancla.getBoundingClientRect();
      const ancho = 380;
      x = r.right + 12 + ancho < window.innerWidth ? r.right + 12 : Math.max(12, r.left - ancho - 12);
      y = Math.max(12, Math.min(r.top - 40, window.innerHeight - 560 - 12));
    }
    setChat({ ...c, n: (chat?.n ?? 0) + 1, x, y });
  }

  if (fallo && !cargado) return <p className={s.aviso}>No se ha podido cargar el Inicio. Prueba a recargar la página.</p>;
  if (!resumen || !series) return <Cargando />;

  // ---------- tareas de hoy ----------
  // Lo que sale de otros sitios (cumpleaños de hoy, bonos a punto de caducar, pagos pendientes) y las tareas de hoy de la lista de Tareas; las atrasadas, aparte.
  const tareas: Tarea[] = [];
  const cumpleHoy = avisos?.cumples.find((c) => c.faltan === 0);
  if (cumpleHoy) {
    tareas.push({
      clave: `cumple-${cumpleHoy.id}`,
      ico: "regalo",
      t: `Felicita a ${cumpleHoy.nombre}`,
      sub: cumpleHoy.edad > 0 ? `Hoy cumple ${cumpleHoy.edad} años` : "Hoy es su cumpleaños",
      boton: "Felicitar",
      chat: { id: cumpleHoy.id, nombre: cumpleHoy.nombre, texto: `FELIZ CUMPLEAÑOS!! ${primerNombre(cumpleHoy.nombre)}` },
    });
  }
  for (const b of (avisos?.caducan ?? []).filter((x) => x.faltan <= 2).slice(0, 3)) {
    tareas.push({
      clave: `bono-${b.userId}`,
      ico: "arena",
      t: `Avisa a ${b.nombre}`,
      sub: `Su bono ${caduca(b.faltan)}`,
      boton: "Avisar",
      chat: { id: b.userId, nombre: b.nombre, texto: `Hola ${primerNombre(b.nombre)}, tu bono ${b.tarifa} ${caduca(b.faltan)}. ¿Quieres que lo renovemos?` },
    });
  }
  const debe = resumen.pendientes.personas.length;
  if (debe > 0) {
    tareas.push({
      clave: "pendientes",
      ico: "euro",
      t: "Reclama los pagos pendientes",
      sub: `${debe} ${debe === 1 ? "persona" : "personas"} · ${eur(resumen.pendientes.total / 100)}`,
      boton: "Ver pagos",
      href: "/admin/bonos",
    });
  }
  for (const x of tareasReales?.hoy ?? []) tareas.push(tareaReal(x, false));
  const atrasadas: Tarea[] = (tareasReales?.atrasadas ?? []).map((x) => tareaReal(x, true));
  const estaHecha = (x: Tarea) => (x.realId ? hechasReales.has(x.realId) : hechas.has(x.clave));
  const nHechas = tareas.filter(estaHecha).length;

  const fila = (x: Tarea) => {
    const hecha = estaHecha(x);
    return (
      <div key={x.clave} className={`${s.tarea} ${hecha ? s.hecha : ""}`}>
        <button type="button" className={s.chk} aria-label={hecha ? "Marcar como pendiente" : "Marcar como hecha"} aria-pressed={hecha} onClick={() => marcar(x, !hecha)}>
          {hecha && <IconoBento n="ok" s={16} />}
        </button>
        <span className={s.ic} style={{ display: "inline-flex", color: "var(--sec)" }}>
          <IconoBento n={x.ico} s={20} />
        </span>
        <div className={s.tx}>
          <b>{x.t}</b>
          <span>{x.sub}</span>
        </div>
        {x.href ? (
          <Link href={x.href} className={s.pill}>
            {x.boton}
          </Link>
        ) : (
          <button type="button" className={s.pill} onClick={(e) => x.chat && abrirChat({ ...x.chat, clave: x.clave }, e.currentTarget)}>
            {x.boton}
          </button>
        )}
      </div>
    );
  };

  // ---------- indicadores ----------
  // Cifras del mes elegido en el filtro y del mes anterior a ese.
  const idxMes = (k: ClaveSerie) => series[k].d.length - 1 - atras;
  const valorMes = (k: ClaveSerie) => (periodo ? (periodo.datos?.actual[k as keyof CifrasPeriodo] ?? 0) : (series[k].d[idxMes(k)] ?? 0));
  const previoMes = (k: ClaveSerie) => (periodo ? (periodo.datos?.anterior[k as keyof CifrasPeriodo] ?? 0) : (series[k].d[idxMes(k) - 1] ?? 0));
  const comparadoCon = periodo ? "vs periodo anterior" : "vs mes anterior";
  const m = metrica(sel);

  // ---------- alumnos por servicio ----------
  const act = resumen.activos;
  const aroAlumnos: ItemAro[] = [
    { n: "Clases grupales", v: act.grupal },
    { n: "Individual", v: act.individual },
    { n: "Online", v: act.online },
  ];
  const dinero = [
    { n: "Clases grupales", v: resumen.ingresosServicio.grupal.mes / 100 },
    { n: "Individual", v: resumen.ingresosServicio.individual.mes / 100 },
    { n: "Online", v: resumen.ingresosServicio.online.mes / 100 },
  ];
  const maxDinero = Math.max(...dinero.map((d) => d.v), 1);

  // ---------- visitas y formularios ----------
  const webs = series.webs ?? [];
  const datosWeb = series.porWeb?.[webSel] ?? series.porWeb?.todas ?? { formularios: [], visitas: [] };
  const formsMes = datosWeb.formularios[datosWeb.formularios.length - 1] ?? 0;
  const visitasMes = datosWeb.visitas[datosWeb.visitas.length - 1] ?? 0;
  const hayVisitas = datosWeb.visitas.some((v) => v > 0);
  const hayFormularios = webs.length > 0 || datosWeb.formularios.some((v) => v > 0);

  // ---------- calendario de cumpleaños ----------
  const primero = new Date(cal.y, cal.m, 1);
  const vacios = (primero.getDay() + 6) % 7;
  const ndias = new Date(cal.y, cal.m + 1, 0).getDate();
  const porDia = new Map<number, SeriesBento["cumples"]>();
  for (const c of series.cumples) {
    if (c.mes !== cal.m + 1) continue;
    const d = c.mes === 2 && c.dia === 29 && !bisiesto(cal.y) ? 28 : c.dia;
    porDia.set(d, [...(porDia.get(d) ?? []), c]);
  }
  const mesTxt = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric" }).format(primero);
  const hoyMedianoche = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).getTime();
  const esHoy = (d: number) => cal.y === hoy.getFullYear() && cal.m === hoy.getMonth() && d === hoy.getDate();
  const personasDia = dia !== null ? (porDia.get(dia) ?? []) : [];
  const cuandoDia = dia !== null ? Math.round((new Date(cal.y, cal.m, dia).getTime() - hoyMedianoche) / 86_400_000) : 0;
  const fechaDia = dia !== null ? new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long" }).format(new Date(cal.y, cal.m, dia)) : "";

  // Lista de cumpleaños por orden: el que toca antes, primero.
  const proximosCumples = series.cumples
    .map((c) => {
      const diaC = (y: number) => new Date(y, c.mes - 1, c.mes === 2 && c.dia === 29 && !bisiesto(y) ? 28 : c.dia);
      let d = diaC(hoy.getFullYear());
      if (d.getTime() < hoyMedianoche) d = diaC(hoy.getFullYear() + 1);
      return { c, d, faltan: Math.round((d.getTime() - hoyMedianoche) / 86_400_000), edad: d.getFullYear() - c.anio };
    })
    .sort((a, b) => a.faltan - b.faltan);

  const fecha = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Madrid" }).format(hoy);
  const caducan = avisos?.caducan ?? [];
  const bonosVistos = todosBonos ? caducan : caducan.slice(0, 5);

  return (
    <div className={`${s.raiz} ${s.estilo}`}>
      <header className={s.titulo}>
        <Avatar nombre={nombre} url={foto} tamano={56} />
        <div className={s.tx}>
          <small>{fecha}</small>
          <h1>
            ¡{saludo}, {nombre}!
          </h1>
          <p>{frase || "Vamos a ver cómo va todo."}</p>
        </div>
        <div className={s.accionesTitulo}>
          {series && (
            <>
              <div className={s.filtroMes} role="group" aria-label="Mes de las cifras">
                {[
                  [0, "Este mes"],
                  [1, "Mes anterior"],
                ].map(([n, texto]) => (
                  <button
                    key={texto}
                    type="button"
                    aria-pressed={!periodo && atras === n}
                    onClick={() => {
                      setPeriodo(null);
                      setAtras(n as number);
                    }}
                  >
                    {texto}
                  </button>
                ))}
              </div>
              <CalendarioRango elegido={periodo} alElegir={elegirPeriodo} />
            </>
          )}
          {accion}
        </div>
      </header>

      <div className={s.bento}>
        <section className={`${s.t} ${s.tareas}`}>
          <span className={s.eti}>
            <span className={s.ic}>
              <IconoBento n="lista" />
            </span>
            Hoy te toca
          </span>
          <p className={s.peq}>{tareas.length === 0 ? "Hoy no tienes nada pendiente." : "Lo de hoy. Márcalo cuando lo hagas."}</p>
          {tareas.length > 0 && (
            <div className={s.prog}>
              <div className={s.barra}>
                <i style={{ width: `${(nHechas / tareas.length) * 100}%` }} />
              </div>
              <small>{nHechas === tareas.length ? "¡Todo hecho!" : `${nHechas} de ${tareas.length} hechas`}</small>
            </div>
          )}
          <div className={s.listaTareas}>{tareas.map(fila)}</div>
          {atrasadas.length > 0 && (
            <>
              <button type="button" className={s.verMas} aria-expanded={verAtrasadas} onClick={() => setVerAtrasadas(!verAtrasadas)}>
                {verAtrasadas ? "Ocultar las atrasadas" : `Ver las atrasadas (${atrasadas.length})`}
              </button>
              {verAtrasadas && <div className={s.listaTareas}>{atrasadas.map(fila)}</div>}
            </>
          )}
        </section>

        {PRINCIPALES.map((k) => {
          const mt = metrica(k);
          const hasta = series.meses.length - atras;
          const desde = Math.max(0, hasta - 8);
          const d = series[k].d.slice(desde, hasta);
          const mx = Math.max(...d, 1);
          const meses = series.meses.slice(desde, hasta);
          return (
            <button key={k} type="button" className={`${s.t} ${s.kpi}`} onClick={() => { setVistaDet("grafica"); setDetalle(k); }} aria-label={`${mt.t}: ver el detalle`}>
              <span className={s.ayuda}>
                <IconoBento n="duda" s={16} />
              </span>
              <span className={s.eti}>
                <span className={s.ic}>
                  <IconoBento n={mt.ico} />
                </span>
                {mt.t}
              </span>
              <span className={s.num}>
                <Cifra valor={valorMes(k)} f={mt.f} />
              </span>
              <span className={s.peq}>
                <Delta actual={valorMes(k)} anterior={previoMes(k)} subeBueno={mt.subeBueno} /> {comparadoCon}
              </span>
              <span className={s.barritas}>
                {d.map((v, j) => (
                  <span key={meses[j]} className={s.bc}>
                    <i style={{ height: listo ? Math.max(8, (v / mx) * 40) : 4, ["--d" as string]: `${j * 70}ms` }} />
                    <em>{meses[j].slice(0, 3)}</em>
                  </span>
                ))}
              </span>
            </button>
          );
        })}

        <section className={`${s.t} ${s.s2} ${s.oAlu}`}>
          <span className={s.eti}>
            <span className={s.ic}>
              <IconoBento n="grupo" />
            </span>
            Tus alumnos/as activas
          </span>
          <Aro items={aroAlumnos} centro={String(act.total)} sub="en total" listo={listo} />
          <div className={s.filas}>
            <span className={s.peq}>Dinero por servicio este mes</span>
            {dinero.map((d, k) => (
              <Fragment key={d.n}>
                <div>
                  <span>{d.n}</span>
                  <b>{eur(d.v)}</b>
                </div>
                <div className={s.pista}>
                  <i style={{ background: COL[k], width: listo ? `${Math.round((d.v / maxDinero) * 100)}%` : 0 }} />
                </div>
              </Fragment>
            ))}
          </div>
        </section>

        <section ref={tarjetaCum} className={`${s.t} ${s.s2} ${s.oCum} ${s.tcum}`}>
          <span className={s.eti}>
            <span className={s.ic}>
              <IconoBento n="regalo" />
            </span>
            Cumpleaños
          </span>
          <ConmutaVista valor={vistaCum} cambiar={(v) => { setVistaCum(v); setDia(null); setChat(null); }} />
          {vistaCum === "lista" ? (
            <div className={s.listaScroll}>
              {proximosCumples.length === 0 && <p className={s.peq}>Aún no hay cumpleaños: salen los de quien lo tiene activado en Ajustes.</p>}
              {proximosCumples.map(({ c, d, faltan, edad }) => (
                <div key={c.id} className={s.det}>
                  <Circulo nombre={c.nombre} url={fotos[c.id]} t={44} />
                  <div className={s.tx}>
                    <b style={{ fontSize: "1rem" }}>{c.nombre}</b>
                    <span>
                      {cuandoTxt(faltan)} · {new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long" }).format(d)}
                      {edad > 0 ? ` · ${edad} años` : ""}
                    </span>
                  </div>
                  <button type="button" className={s.pill} onClick={(e) => abrirChat({ id: c.id, nombre: c.nombre, texto: `FELIZ CUMPLEAÑOS!! ${primerNombre(c.nombre)}` }, e.currentTarget)}>
                    <IconoBento n="chat" s={16} /> Felicitar
                  </button>
                </div>
              ))}
            </div>
          ) : (
          <div className={s.cumBody}>
            <div className={`${s.vista} ${s.vdet} ${dia === null ? s.oculta : ""}`}>
              {dia !== null && (
                <>
                  <button type="button" className={s.volver} onClick={() => { setDia(null); setChat(null); }}>
                    <IconoBento n="izq" s={14} />
                    Calendario
                  </button>
                  <p className={s.cuando}>
                    {cuandoTxt(cuandoDia)} · {fechaDia}
                  </p>
                  {personasDia.map((c) => (
                    <div key={c.id} className={s.det}>
                      <Circulo nombre={c.nombre} url={fotos[c.id]} t={54} />
                      <div className={s.tx}>
                        <b>{c.nombre}</b>
                        <span>{cal.y - c.anio > 0 ? `Cumple ${cal.y - c.anio} años` : "Cumpleaños"}</span>
                      </div>
                      <button type="button" className={s.pill} onClick={(e) => abrirChat({ id: c.id, nombre: c.nombre, texto: `FELIZ CUMPLEAÑOS!! ${primerNombre(c.nombre)}` }, e.currentTarget)}>
                        <IconoBento n="chat" s={16} /> Felicitar
                      </button>
                    </div>
                  ))}
                </>
              )}
            </div>
            <div className={`${s.vista} ${dia !== null ? s.oculta : ""}`}>
              <div className={s.cabCal}>
                <span className={s.mes}>{mesTxt}</span>
                <span className={s.nav}>
                  <button type="button" aria-label="Mes anterior" onClick={() => setCal((c) => (c.m === 0 ? { y: c.y - 1, m: 11 } : { y: c.y, m: c.m - 1 }))}>
                    <IconoBento n="izq" s={16} />
                  </button>
                  <button type="button" aria-label="Mes siguiente" onClick={() => setCal((c) => (c.m === 11 ? { y: c.y + 1, m: 0 } : { y: c.y, m: c.m + 1 }))}>
                    <IconoBento n="der" s={16} />
                  </button>
                </span>
              </div>
              <div className={s.sem}>
                {["L", "M", "X", "J", "V", "S", "D"].map((x) => (
                  <span key={x}>{x}</span>
                ))}
              </div>
              <div className={s.dias7}>
                {Array.from({ length: 42 }, (_, i) => {
                  const d = i - vacios + 1;
                  if (d < 1 || d > ndias) return <span key={i} className={`${s.dia} ${s.f}`} />;
                  const hay = porDia.has(d);
                  return hay ? (
                    <button key={i} type="button" className={`${s.dia} ${s.cum} ${esHoy(d) ? s.hoy : ""}`} aria-label={`Cumpleaños el ${d}`} onClick={() => setDia(d)}>
                      {d}
                    </button>
                  ) : (
                    <span key={i} className={`${s.dia} ${esHoy(d) ? s.hoy : ""}`}>
                      {d}
                    </span>
                  );
                })}
              </div>
              <p className={s.peq}>{series.cumples.length === 0 ? "Aún no hay cumpleaños: salen los de quien lo tiene activado en Ajustes." : "Los puntos marcan los cumpleaños. Pulsa un día para felicitar."}</p>
            </div>
          </div>
          )}
        </section>

        <section className={`${s.t} ${s.s2} ${s.oPag}`}>
          <span className={s.eti}>
            <span className={s.ic}>
              <IconoBento n="diana" />
            </span>
            Visitas y formularios
          </span>
          {hayFormularios ? (
            <>
              {webs.length > 1 && (
                <label className={s.selWeb}>
                  <span>Web</span>
                  <select value={webSel} onChange={(e) => setWebSel(e.target.value)} aria-label="Elegir la web">
                    <option value="todas">Todas las webs</option>
                    {webs.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.nombre}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <p className={s.peq}>
                Este mes: <b style={{ fontWeight: 600, color: "var(--carbon)" }}>{num(formsMes)}</b> {formsMes === 1 ? "formulario enviado" : "formularios enviados"}
                {hayVisitas ? ` de ${num(visitasMes)} ${visitasMes === 1 ? "visita" : "visitas"}${visitasMes > 0 ? ` (${num((formsMes / visitasMes) * 100, 1)} %)` : ""}` : ""}.
                {!hayVisitas && " Las visitas se empiezan a contar cuando pegas el código de visitas en tu web (Leads → Conectar formularios → «Cómo usarla»)."}
              </p>
              <Alternar modo={modoWeb} onCambio={setModoWeb} />
              <div className={`${s.leyenda} ${s.lw}`}>
                <span>
                  <i style={{ ["--c" as string]: "var(--sec)" }} />
                  Visitas a la web
                </span>
                <span>
                  <i style={{ ["--c" as string]: "var(--acento)" }} />
                  Formularios enviados
                </span>
              </div>
              <div style={{ marginTop: "auto" }}>
                <Grafica meses={series.meses} series={seriesWeb} f={entero} modo={modoWeb} alto={200} />
              </div>
            </>
          ) : (
            <p className={s.peq}>Todavía no hay ninguna web conectada. Conecta tu formulario en Leads y aquí verás cuánta gente entra en tu web y cuánta rellena el formulario.</p>
          )}
        </section>

        <section className={`${s.t} ${s.s2} ${s.oBon}`}>
          <span className={s.eti}>
            <span className={s.ic}>
              <IconoBento n="arena" />
            </span>
            Bonos que se acaban
          </span>
          <ConmutaVista valor={vistaBon} cambiar={setVistaBon} />
          {vistaBon === "calendario" && <CalendarioBonos caducan={caducan} hoy={hoy} fotos={fotos} />}
          {vistaBon === "lista" && caducan.length === 0 && <p className={s.peq}>Ningún bono caduca en los próximos {avisos?.diasBonos ?? "días"} días.</p>}
          {vistaBon === "lista" && bonosVistos.map((b, i) => (
            <Link key={`${b.userId}-${i}`} href={`/admin/usuarios/${b.userId}`} className={`${s.cad} ${i === 0 ? s.p : ""}`}>
              <Circulo nombre={b.nombre} url={fotos[b.userId]} t={38} />
              <div className={s.tx}>
                <b style={{ fontWeight: 600 }}>{b.nombre}</b>
                <small>{b.tarifa}</small>
              </div>
              <span className={`${s.dias} ${b.faltan <= 1 ? s.u : ""}`}>{cuandoCorto(b.faltan)}</span>
            </Link>
          ))}
          {vistaBon === "lista" && caducan.length > 5 && (
            <button type="button" className={s.verMas} onClick={() => setTodosBonos(!todosBonos)}>
              {todosBonos ? "Ver menos" : `Ver los ${caducan.length}`}
            </button>
          )}
        </section>

        <section className={`${s.t} ${s.s4} ${s.oGra}`}>
          <span className={s.eti}>
            <span className={s.ic}>
              <IconoBento n="columnas" />
            </span>
            Mira cómo ha ido todo
          </span>
          <p className={s.peq}>{m.exp}</p>
          <div className={s.cabG}>
            <div className={s.sw} role="group" aria-label="Qué quieres ver">
              {METRICAS.map((x) => (
                <button key={x.k} type="button" aria-pressed={sel === x.k} onClick={() => setSel(x.k)}>
                  {x.t}
                </button>
              ))}
            </div>
            <div className={s.selwrap}>
              <select value={sel} onChange={(e) => setSel(e.target.value as Clave)} aria-label="Qué quieres ver">
                {METRICAS.map((x) => (
                  <option key={x.k} value={x.k}>
                    {x.t}
                  </option>
                ))}
              </select>
              <IconoBento n="abajo" s={16} />
            </div>
            <Alternar modo={modo} onCambio={setModo} />
          </div>
          <div className={s.leyenda}>
            <span>
              <i style={{ ["--c" as string]: "var(--acento)" }} />
              Este año
            </span>
            <span>
              <i style={{ ["--c" as string]: "var(--sec)" }} />
              Año anterior
            </span>
            <span>Mides: {m.unidad}</span>
          </div>
          <Grafica meses={series.meses} series={seriesSel} f={m.f} modo={modo} />
        </section>
      </div>

      <dialog
        ref={dlg}
        className={s.detalle}
        onClose={() => setDetalle(null)}
        onClick={(e) => e.target === e.currentTarget && setDetalle(null)}
      >
        {detalle && (
          <div className={s.in}>
            <button type="button" className={s.x} onClick={() => setDetalle(null)} aria-label="Cerrar">
              <IconoBento n="x" s={18} />
            </button>
            <div className={s.cabDetalle}>
              <span className={s.eti}>
                <span className={s.ic}>
                  <IconoBento n={metrica(detalle).ico} />
                </span>
                {metrica(detalle).t}
              </span>
              {(detalle === "cobrado" || detalle === "altas" || detalle === "perdidas") && (
                <div className={s.conmuta} role="group" aria-label="Qué quieres ver">
                  <button type="button" aria-pressed={vistaDet === "grafica"} aria-label="Ver la gráfica" title="Gráfica" onClick={() => setVistaDet("grafica")}>
                    <IconoBento n="lineas" s={16} />
                  </button>
                  <button type="button" aria-pressed={vistaDet === "datos"} aria-label={detalle === "cobrado" ? "Ver los pagos" : "Ver las personas"} title={detalle === "cobrado" ? "Pagos" : "Personas"} onClick={() => setVistaDet("datos")}>
                    <IconoBento n={detalle === "cobrado" ? "euro" : "grupo"} s={16} />
                  </button>
                </div>
              )}
            </div>
            <h2 style={{ fontSize: "2.4rem", letterSpacing: "-0.04em" }}>{metrica(detalle).f(valorMes(detalle))}</h2>
            <div className={s.peq}>
              <Delta actual={valorMes(detalle)} anterior={previoMes(detalle)} subeBueno={metrica(detalle).subeBueno} /> {periodo ? "respecto al periodo anterior" : "respecto al mes anterior"} ({metrica(detalle).f(previoMes(detalle))})
            </div>
            <div className={s.exp}>
              <b>¿Qué significa?</b>
              <br />
              {metrica(detalle).exp}
            </div>
            <div className={s.cuerpoDetalle}>
              {vistaDet === "grafica" || (detalle !== "cobrado" && detalle !== "altas" && detalle !== "perdidas") ? (
                <Grafica meses={series.meses} series={seriesDet} f={metrica(detalle).f} modo="lineas" alto={180} />
              ) : lineas === null ? (
                <Cargando />
              ) : lineas.length === 0 ? (
                <p className={s.peq}>{detalle === "cobrado" ? "No hay pagos en este periodo." : detalle === "altas" ? "No hay altas en este periodo." : "No hay pérdidas en este periodo."}</p>
              ) : (
                <div className={s.lineasDetalle}>
                  {lineas.map((l) => {
                    const dentro = (
                      <>
                        {detalle !== "cobrado" && <Circulo nombre={l.nombre} url={fotos[l.id]} t={34} />}
                        <div className={s.tx}>
                          <b style={{ fontWeight: 600 }}>{l.nombre}</b>
                          <small>
                            {l.texto}
                            {l.fecha ? ` · ${fechaLinea(l.fecha)}` : ""}
                          </small>
                        </div>
                        {l.devolucion && <span className={s.etiquetaRoja}>Devolución</span>}
                        {l.importe !== undefined && <span className={`${s.imp} ${l.devolucion ? s.importeNegativo : ""}`}>{eurLinea(l.importe)}</span>}
                      </>
                    );
                    return l.userId ? (
                      <Link key={l.id} href={`/admin/usuarios/${l.userId}`} className={s.lineaDetalle}>
                        {dentro}
                      </Link>
                    ) : (
                      <div key={l.id} className={s.lineaDetalle}>
                        {dentro}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </dialog>

      {chat && (
        <div
          ref={ventanaChat}
          className={s.chat}
          role="dialog"
          aria-label={`Mensajes con ${chat.nombre}`}
          style={chat.x !== undefined && chat.y !== undefined ? { left: chat.x, top: chat.y } : undefined}
        >
          <div className={s.chatCab}>
            <b>{chat.nombre}</b>
            <button type="button" onClick={() => setChat(null)} aria-label="Cerrar el chat">
              <IconoBento n="x" s={18} />
            </button>
          </div>
          <div className={s.chatCuerpo}>
            <ChatPersona key={`${chat.id}-${chat.n}`} userId={chat.id} textoInicial={chat.texto} alEnviar={() => { const x = [...tareas, ...atrasadas].find((y) => y.clave === chat.clave); if (x && !estaHecha(x)) marcar(x, true); }} fallback={<p className={s.aviso} style={{ padding: 14 }}>No se ha podido abrir el chat con esta persona.</p>} />
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Avatar from "../Avatar";
import { obtenerFotos } from "../perfil/acciones";
import Icono from "../Icono";
import { createClient } from "@/lib/supabase/client";
import { abrirPrivado, alumnosParaChat, borrarMensaje, cancelarProgramado, editarMensaje, obtenerProgramados, programarMensaje, crearGrupo, enviarMensaje, obtenerConversacion, obtenerConversaciones, buscarGifs, prepararAdjunto, silenciar } from "./acciones";
import styles from "./chat.module.css";
import { enLinea, textoEstado } from "./estado";
import { CATEGORIAS_EMOJI } from "./emojis";
import { EVENTO_COMPARTIR, type CitaChat } from "../admin/usuarios/[id]/compartirChat";
import { MAX_ADJUNTO, MAX_TEXTO, type Adjunto, type AlumnoOpcion, type ConversacionFila, type DetalleConversacion, type MensajeFila, type Programado, type ResultadoGif } from "./tipos";
import Cargando from "@/app/Cargando";
import { Figtree } from "next/font/google";
import { EVENTO_SIN_LEER } from "./sinLeer";

const figtree = Figtree({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap" });

const REFRESCO_LISTA = 8000;
const REFRESCO_MENSAJES = 4000;

// ✓ enviado · ✓✓ entregado · ✓✓ azul leído
function Ticks({ estado }: { estado: "enviado" | "entregado" | "leido" }) {
  const etiqueta = estado === "leido" ? "Leído" : estado === "entregado" ? "Entregado" : "Enviado";
  return (
    <span className={`${styles.ticks} ${estado === "leido" ? styles.ticksLeido : ""}`} role="img" aria-label={etiqueta} title={etiqueta}>
      <svg width="18" height="12" viewBox="0 0 18 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M1.5 6.5 4.5 9.5 10.5 2.5" />
        {estado !== "enviado" && <path d="M7 9.5 8 10.5 14.5 2.5" />}
      </svg>
    </span>
  );
}

const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });
const dia = (iso: string) => {
  const f = new Date(iso);
  const hoy = new Date();
  const ayer = new Date(Date.now() - 86_400_000);
  const clave = (d: Date) => d.toLocaleDateString("es-ES", { timeZone: "Europe/Madrid" });
  if (clave(f) === clave(hoy)) return "Hoy";
  if (clave(f) === clave(ayer)) return "Ayer";
  return f.toLocaleDateString("es-ES", { day: "numeric", month: "long", timeZone: "Europe/Madrid" });
};
const cortoLista = (iso: string) => (dia(iso) === "Hoy" ? hora(iso) : dia(iso) === "Ayer" ? "Ayer" : new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short", timeZone: "Europe/Madrid" }));

type Pestana = "todos" | "sin-leer" | "grupos";

const MAX_GRABACION = 5 * 60; // segundos
const ACEPTA = {
  foto: "image/jpeg,image/png,image/webp,image/gif",
  video: "video/mp4,video/webm,video/quicktime",
  documento: ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,audio/*",
};

const tamanoLegible = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const tiempo = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// Pone cada emoji dentro de una marca que el tema oscuro respeta (así se ven igual que en claro).
const EMOJI = /(\p{Extended_Pictographic}(?:\uFE0F|\u20E3|[\u{1F3FB}-\u{1F3FF}]|\u200D\p{Extended_Pictographic})*|\p{Regional_Indicator}{2})/gu;
function ConEmojis({ texto }: { texto: string }) {
  return (
    <>
      {texto.split(EMOJI).map((trozo, i) =>
        i % 2 === 1 ? (
          <span key={i} className={styles.emoji}>
            {trozo}
          </span>
        ) : (
          trozo
        ),
      )}
    </>
  );
}

// Iconos propios de la caja de escribir (en Icono.tsx no hay emoji, clip ni micrófono).
function Ic({ children }: { children: React.ReactNode }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

// Buscador de GIFs o stickers (Giphy). Al elegir uno se manda al momento.
function PanelGifs({ sticker, alElegir }: { sticker: boolean; alElegir: (g: ResultadoGif) => void }) {
  const [consulta, setConsulta] = useState("");
  const [resultados, setResultados] = useState<ResultadoGif[]>([]);
  const [cargando, setCargando] = useState(true);
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    let vigente = true;
    const t = setTimeout(
      async () => {
        const r = await buscarGifs(consulta, sticker, 0);
        if (!vigente) return;
        setResultados(r.resultados);
        setAviso(r.ok ? (r.resultados.length === 0 ? "No hay resultados." : "") : (r.error ?? "No se han podido cargar."));
        setCargando(false);
      },
      consulta ? 400 : 0,
    );
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga de resultados al abrir o buscar
    setCargando(true);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [consulta, sticker]);

  // Dos columnas: cada GIF va a la más baja, para que no queden huecos
  const columnas: ResultadoGif[][] = [[], []];
  const alturas = [0, 0];
  for (const g of resultados) {
    const i = alturas[0] <= alturas[1] ? 0 : 1;
    columnas[i].push(g);
    alturas[i] += g.alto / g.ancho;
  }

  return (
    <div className={styles.gifs}>
      <div className={styles.gifsBuscar}>
        <Icono nombre="lupa" tamano={15} />
        <input value={consulta} onChange={(e) => setConsulta(e.target.value)} placeholder={sticker ? "Buscar stickers" : "Buscar GIFs"} aria-label={sticker ? "Buscar stickers" : "Buscar GIFs"} />
      </div>
      <div className={`${styles.gifsRejilla} ${sticker ? styles.gifsStickers : ""}`}>
        {cargando && <Cargando />}
        {!cargando && aviso && <p className={styles.vacio}>{aviso}</p>}
        {!cargando && resultados.length > 0 && (
          <div className={styles.gifsColumnas}>
            {columnas.map((col, i) => (
              <div key={i} className={styles.gifsColumna}>
                {col.map((g) => (
                  <button key={g.id} type="button" onClick={() => alElegir(g)} aria-label={sticker ? "Enviar sticker" : "Enviar GIF"} style={{ aspectRatio: `${g.ancho} / ${g.alto}` }}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- imagen externa de Giphy */}
                    <img src={g.vista} alt="" loading="lazy" />
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
      <small className={styles.giphy}>Powered by GIPHY</small>
    </div>
  );
}

// Estos adjuntos van sin burbuja de color: solo la imagen y la hora debajo. El audio sí lleva burbuja.
const SIN_FONDO: string[] = ["imagen", "gif", "sticker"];

const mmss = (s: number) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "0:00");

// Forma de onda de mentira pero estable: la misma para el mismo audio.
const BARRAS = 34;
const alturas = (clave: string) => {
  let h = 7;
  for (const c of clave) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return Array.from({ length: BARRAS }, (_, i) => {
    h = (h * 1103515245 + 12345 + i) >>> 0;
    const base = 0.35 + ((h >>> 8) % 100) / 160; // 0.35 – 0.97
    return Math.round(base * 100);
  });
};

// Audio al estilo de las apps de mensajería: play, onda con punto de avance y duración. Azul si es mío.
// En grupos lleva la foto (o iniciales) de quien lo envía; en chats de dos, no.
function AudioMensaje({ url, avatar }: { url: string; avatar?: string | null }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [suena, setSuena] = useState(false);
  const [actual, setActual] = useState(0);
  const [total, setTotal] = useState(0);
  const barras = useMemo(() => alturas(url.split("?")[0]), [url]);
  const hay = Number.isFinite(total) && total > 0;
  const avance = hay ? Math.min(1, actual / total) : 0;
  // Mientras suena, la barra se mueve en cada imagen (no solo 4 veces por segundo, que es lo que avisa el audio).
  useEffect(() => {
    if (!suena) return;
    let vivo = true;
    let id = 0;
    const paso = () => {
      if (!vivo) return;
      const a = audio.current;
      if (a) setActual(a.currentTime);
      id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => {
      vivo = false;
      cancelAnimationFrame(id);
    };
  }, [suena]);
  // Los audios grabados en el navegador no traen la duración: se averigua para que la barra pueda avanzar.
  const averiguarDuracion = (a: HTMLAudioElement) => {
    if (Number.isFinite(a.duration)) return setTotal(a.duration);
    const volver = () => {
      a.removeEventListener("timeupdate", volver);
      a.currentTime = 0;
      setTotal(a.duration);
    };
    a.addEventListener("timeupdate", volver);
    a.currentTime = 1e101;
  };
  const saltar = (e: React.PointerEvent<HTMLDivElement>) => {
    const a = audio.current;
    if (!a || !hay) return;
    const r = e.currentTarget.getBoundingClientRect();
    a.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * total;
  };
  return (
    <div className={styles.audioWa}>
      <audio
        ref={audio}
        src={url}
        preload="metadata"
        onLoadedMetadata={(e) => averiguarDuracion(e.currentTarget)}
        onDurationChange={(e) => Number.isFinite(e.currentTarget.duration) && setTotal(e.currentTarget.duration)}
        onTimeUpdate={(e) => setActual(e.currentTarget.currentTime)}
        onPlay={() => setSuena(true)}
        onPause={() => setSuena(false)}
        onEnded={() => (setSuena(false), setActual(0))}
      />
      {avatar !== undefined && (
        <span className={styles.audioFoto}>
          <Avatar nombre={avatar ?? ""} tamano={40} />
          <svg className={styles.audioMic} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
          </svg>
        </span>
      )}
      <button type="button" className={styles.audioPlay} aria-label={suena ? "Pausar el audio" : "Reproducir el audio"} onClick={() => (suena ? audio.current?.pause() : void audio.current?.play())}>
        {suena ? (
          <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <rect x="6" y="5" width="4" height="14" rx="1" />
            <rect x="14" y="5" width="4" height="14" rx="1" />
          </svg>
        ) : (
          <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
          </svg>
        )}
      </button>
      <div className={styles.audioOnda} onPointerDown={saltar} role="slider" aria-label="Posición del audio" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(avance * 100)}>
        <div className={styles.audioBarras}>
          {barras.map((h, i) => (
            <i key={i} style={{ height: `${h}%` }} className={(i + 0.5) / BARRAS <= avance ? styles.audioHecha : undefined} />
          ))}
        </div>
        <b className={styles.audioPunto} style={{ left: `${avance * 100}%` }} />
        <span className={styles.audioTiempo}>{suena || actual > 0 ? mmss(actual) : mmss(total)}</span>
      </div>
    </div>
  );
}

// El archivo de un mensaje: foto, vídeo, audio o documento.
// Visor a pantalla completa de fotos y vídeos del chat: flechas o deslizar para pasar, X para cerrar.
function Visor({ medios, id, cambiar, cerrar }: { medios: MensajeFila[]; id: string; cambiar: (id: string) => void; cerrar: () => void }) {
  const i = medios.findIndex((m) => m.id === id);
  const inicioToque = useRef<number | null>(null);
  const ir = useCallback(
    (d: number) => {
      const n = medios[i + d];
      if (n) cambiar(n.id);
    },
    [medios, i, cambiar],
  );
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") cerrar();
      else if (e.key === "ArrowLeft") ir(-1);
      else if (e.key === "ArrowRight") ir(1);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [ir, cerrar]);
  if (i < 0) return null;
  const m = medios[i];
  const a = m.adjunto!;
  return (
    <div
      className={styles.visor}
      role="dialog"
      aria-modal="true"
      aria-label="Ver archivo"
      onClick={cerrar}
      onTouchStart={(e) => (inicioToque.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        const x0 = inicioToque.current;
        inicioToque.current = null;
        if (x0 === null) return;
        const dx = e.changedTouches[0].clientX - x0;
        if (Math.abs(dx) > 60) ir(dx > 0 ? -1 : 1);
      }}
    >
      <button type="button" className={styles.visorCerrar} onClick={(e) => (e.stopPropagation(), cerrar())} aria-label="Cerrar">
        ✕
      </button>
      <div className={styles.visorContador}>
        {i + 1} / {medios.length} · {dia(m.creadoEn)}
      </div>
      {i > 0 && (
        <button type="button" className={`${styles.visorFlecha} ${styles.visorIzq}`} onClick={(e) => (e.stopPropagation(), ir(-1))} aria-label="Anterior">
          ‹
        </button>
      )}
      {a.tipo === "video" ? (
        <video key={m.id} className={styles.visorMedio} src={a.url} controls autoPlay playsInline onClick={(e) => e.stopPropagation()} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- enlace temporal del almacén privado
        <img key={m.id} className={styles.visorMedio} src={a.url} alt={a.nombre} onClick={(e) => e.stopPropagation()} />
      )}
      {i < medios.length - 1 && (
        <button type="button" className={`${styles.visorFlecha} ${styles.visorDer}`} onClick={(e) => (e.stopPropagation(), ir(1))} aria-label="Siguiente">
          ›
        </button>
      )}
    </div>
  );
}

function AdjuntoVista({ a, avatar, alAbrir }: { a: Adjunto; avatar?: string | null; alAbrir?: () => void }) {
  if (a.tipo === "gif" || a.tipo === "sticker")
    return (
      <>
        {/* eslint-disable-next-line @next/next/no-img-element -- imagen externa de Giphy */}
        <img src={a.url} alt={a.tipo === "sticker" ? "Sticker" : "GIF"} loading="lazy" className={a.tipo === "sticker" ? styles.adjuntoSticker : styles.adjuntoGif} />
      </>
    );
  if (a.tipo === "imagen")
    return (
      <a
        href={a.url}
        target="_blank"
        rel="noopener noreferrer"
        className={styles.adjuntoImagen}
        onClick={(e) => {
          if (alAbrir) {
            e.preventDefault();
            alAbrir();
          }
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- enlace temporal del almacén privado */}
        <img src={a.url} alt={a.nombre} loading="lazy" />
      </a>
    );
  if (a.tipo === "video") return <video className={styles.adjuntoVideo} src={a.url} controls preload="metadata" playsInline />;
  if (a.tipo === "audio") return <AudioMensaje url={a.url} avatar={avatar} />;
  return (
    <a href={a.url} target="_blank" rel="noopener noreferrer" download={a.nombre} className={styles.adjuntoArchivo}>
      <Icono nombre="documento" tamano={20} />
      <span>
        <strong>{a.nombre}</strong>
        <small>{tamanoLegible(a.bytes)}</small>
      </span>
    </a>
  );
}

// Chat de dos paneles: lista a la izquierda y conversación a la derecha (en el móvil se ve uno a la vez).
// Sirve para el entrenador (puede crear chats, silenciar y borrar) y para el alumno (solo conversa).
export default function Chat({ esEntrenador, pestanaInicial = "todos", convInicial, compacto = false, textoInicial = "", alEnviar }: { esEntrenador: boolean; pestanaInicial?: Pestana; convInicial?: string; compacto?: boolean; textoInicial?: string; alEnviar?: () => void }) {
  const [lista, setLista] = useState<ConversacionFila[] | null>(null);
  const [abierta, setAbierta] = useState<string | null>(convInicial ?? null);
  const [cita, setCita] = useState<CitaChat | null>(null); // «Compartir en el chat» desde la ficha de una persona
  const [detalle, setDetalle] = useState<DetalleConversacion | null>(null);
  const [pestana, setPestana] = useState<Pestana>(pestanaInicial);
  const [busqueda, setBusqueda] = useState("");
  const [buscarMsg, setBuscarMsg] = useState(""); // palabra que se busca dentro de la conversación abierta
  const [verBuscarMsg, setVerBuscarMsg] = useState(false);
  const [verFechas, setVerFechas] = useState(false); // calendario para buscar por fechas
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [progs, setProgs] = useState<Programado[]>([]); // mensajes programados de esta conversación
  const [programando, setProgramando] = useState(false);
  const [cuando, setCuando] = useState("");
  const [verProgs, setVerProgs] = useState(false);
  const [pendiente, setPendiente] = useState<{ archivo: File; vista: string | null } | null>(null); // foto/archivo elegido, aún sin enviar
  const [visor, setVisor] = useState<string | null>(null); // id del mensaje cuya foto o vídeo se ve en grande
  const [verArchivos, setVerArchivos] = useState(false); // todas las fotos, vídeos y documentos del chat
  const [verInfo, setVerInfo] = useState(false); // ficha de la otra persona (como en WhatsApp)
  const [fotoOtro, setFotoOtro] = useState<string | null>(null);
  const [editando, setEditando] = useState<{ id: string; texto: string } | null>(null);
  const limite = useRef(150); // mensajes que se piden: al buscar se piden más
  const [texto, setTexto] = useState(textoInicial); // borrador ya escrito (sin enviar), por ejemplo desde el Inicio
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [nuevo, setNuevo] = useState(false);
  const [verMiembros, setVerMiembros] = useState(false);
  const [emojis, setEmojis] = useState(false);
  const [categoria, setCategoria] = useState(0);
  const [panel, setPanel] = useState<"emoji" | "gif" | "sticker">("emoji");
  const [menuClip, setMenuClip] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [respondiendo, setRespondiendo] = useState<MensajeFila | null>(null); // mensaje al que se está respondiendo
  const [borrando, setBorrando] = useState<string | null>(null); // mensaje que se está a punto de eliminar
  const respuestaActual = useRef<string | null>(null);
  const [grabando, setGrabando] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const cajaTexto = useRef<HTMLTextAreaElement>(null);
  const selectorArchivo = useRef<HTMLInputElement>(null);
  const grabadora = useRef<MediaRecorder | null>(null);
  const trozos = useRef<Blob[]>([]);
  const descartar = useRef(false);
  const reloj = useRef<ReturnType<typeof setInterval> | null>(null);
  const convActual = useRef<string | null>(null);
  const textoActual = useRef("");
  const fin = useRef<HTMLDivElement>(null);
  const zonaMensajes = useRef<HTMLDivElement>(null);
  const pegado = useRef(true); // mientras no suba a leer, se mantiene abajo aunque carguen fotos o audios
  const compositor = useRef<HTMLDivElement>(null);
  const ultimoId = useRef<string | null>(null);

  const cargarLista = useCallback(async () => setLista(await obtenerConversaciones().catch(() => [])), []);
  const cargarDetalle = useCallback(async (id: string) => {
    const d = await obtenerConversacion(id, limite.current).catch(() => null);
    setDetalle((actual) => {
      if (actual && actual.id !== id) return actual;
      if (!d || !actual) return d;
      const conocidas = new Map(actual.mensajes.filter((m) => m.adjunto).map((m) => [m.id, m.adjunto!.url]));
      return { ...d, mensajes: d.mensajes.map((m) => (m.adjunto && conocidas.has(m.id) ? { ...m, adjunto: { ...m.adjunto, url: conocidas.get(m.id)! } } : m)) };
    });
  }, []);

  useEffect(() => {
    if (compacto) return; // dentro de la ficha de una persona no hace falta la lista
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial de datos del servidor
    void cargarLista();
    const t = setInterval(() => document.visibilityState === "visible" && cargarLista(), REFRESCO_LISTA);
    return () => clearInterval(t);
  }, [cargarLista, compacto]);

  // Desde la ficha: al pulsar «Compartir en el chat» llega una cita que se añade al siguiente mensaje.
  useEffect(() => {
    if (!compacto) return;
    const alCompartir = (e: Event) => setCita((e as CustomEvent<CitaChat>).detail);
    window.addEventListener(EVENTO_COMPARTIR, alCompartir);
    return () => window.removeEventListener(EVENTO_COMPARTIR, alCompartir);
  }, [compacto]);

  // Cerrar los menús de emojis/GIF y de adjuntos al pulsar fuera o con Escape
  const hayMenu = emojis || menuClip;
  useEffect(() => {
    if (!hayMenu) return;
    const fuera = (e: PointerEvent) => {
      if (compositor.current && !compositor.current.contains(e.target as Node)) {
        setEmojis(false);
        setMenuClip(false);
      }
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEmojis(false);
        setMenuClip(false);
      }
    };
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [hayMenu]);

  useEffect(() => {
    if (!abierta) return;
    obtenerProgramados(abierta).then(setProgs).catch(() => setProgs([]));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga de la conversación al abrirla
    void cargarDetalle(abierta);
    const t = setInterval(() => document.visibilityState === "visible" && cargarDetalle(abierta), REFRESCO_MENSAJES);
    return () => clearInterval(t);
  }, [abierta, cargarDetalle]);

  // Al llegar mensajes nuevos, baja al último.
  useEffect(() => {
    const ultimo = detalle?.mensajes.at(-1)?.id ?? null;
    if (ultimo !== ultimoId.current) {
      ultimoId.current = ultimo;
      pegado.current = true;
      const z = zonaMensajes.current;
      if (z) z.scrollTop = z.scrollHeight;
    }
  }, [detalle]);

  useEffect(() => {
    convActual.current = abierta;
    textoActual.current = texto;
    respuestaActual.current = respondiendo?.id ?? null;
  }, [abierta, texto, respondiendo]);

  // Si te cambias de conversación o sales de la pantalla mientras grabas, se descarta la grabación.
  useEffect(() => {
    return () => {
      descartar.current = true;
      if (grabadora.current && grabadora.current.state !== "inactive") grabadora.current.stop();
      if (reloj.current) clearInterval(reloj.current);
    };
  }, [abierta]);

  function abrir(id: string) {
    setEmojis(false);
    setMenuClip(false);
    setAbierta(id);
    setDetalle(null);
    setError("");
    setVerMiembros(false);
    setRespondiendo(null);
    setBorrando(null);
    setProgramando(false);
    setVerProgs(false);
    setProgs([]);
    setEditando(null);
    quitarPendiente();
    setVisor(null);
    setVerInfo(false);
    setFotoOtro(null);
    setVerBuscarMsg(false);
    setBuscarMsg("");
    setDesde("");
    setHasta("");
    limite.current = 150;
    ultimoId.current = null;
    pegado.current = true;
  }
  const abajo = () => {
    const z = zonaMensajes.current;
    if (z && pegado.current) z.scrollTop = z.scrollHeight;
  };

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!abierta || enviando || subiendo) return;
    if (pendiente) return void subirYEnviar(pendiente.archivo, false); // el archivo elegido va con lo que se haya escrito como pie
    if (!texto.trim()) return;
    setEnviando(true);
    setError("");
    const completo = cita ? `↪ ${cita.titulo}${cita.detalle ? ` (${cita.detalle})` : ""}\n${texto}`.slice(0, MAX_TEXTO) : texto;
    const r = await enviarMensaje(abierta, completo, undefined, undefined, respondiendo?.id);
    setEnviando(false);
    if (!r.ok) return setError(r.error ?? "No se ha podido enviar.");
    setTexto("");
    setCita(null);
    setRespondiendo(null);
    alEnviar?.(); // avisa a quien haya abierto el chat (por ejemplo, el Inicio marca la tarea como hecha)
    await Promise.all([cargarDetalle(abierta), cargarLista()]);
  }

  function ponEmoji(e: string) {
    const caja = cajaTexto.current;
    const ini = caja?.selectionStart ?? texto.length;
    const fin2 = caja?.selectionEnd ?? texto.length;
    const nuevo = texto.slice(0, ini) + e + texto.slice(fin2);
    if (nuevo.length > MAX_TEXTO) return;
    setTexto(nuevo);
    requestAnimationFrame(() => {
      caja?.focus();
      caja?.setSelectionRange(ini + e.length, ini + e.length);
    });
  }

  function quitarPendiente() {
    setPendiente((p) => {
      if (p?.vista) URL.revokeObjectURL(p.vista);
      return null;
    });
  }

  // Sube un archivo al almacén privado y devuelve su ruta (o null si algo falla, avisando del motivo).
  async function subirArchivo(conv: string, archivo: File, esVoz: boolean): Promise<{ ruta: string; nombre: string } | null> {
    if (archivo.size > MAX_ADJUNTO) {
      setError("El archivo pesa más de 25 MB.");
      return null;
    }
    const permiso = await prepararAdjunto(conv, archivo.name, archivo.size, esVoz);
    if (!permiso.ok || !permiso.ruta || !permiso.token) {
      setError(permiso.error ?? "No se ha podido subir el archivo.");
      return null;
    }
    const { error: errSubida } = await createClient().storage.from("chat").uploadToSignedUrl(permiso.ruta, permiso.token, archivo, { contentType: permiso.mime });
    if (errSubida) {
      setError("No se ha podido subir el archivo. Comprueba tu conexión e inténtalo otra vez.");
      return null;
    }
    return { ruta: permiso.ruta, nombre: esVoz ? "Nota de voz" : archivo.name };
  }

  // Sube un archivo y lo manda como mensaje (con lo que hubiera escrito como pie).
  async function subirYEnviar(archivo: File, esVoz: boolean) {
    const conv = convActual.current;
    if (!conv) return;
    setError("");
    setSubiendo(true);
    try {
      const subido = await subirArchivo(conv, archivo, esVoz);
      if (!subido) return;
      const r = await enviarMensaje(conv, textoActual.current, subido, undefined, respuestaActual.current ?? undefined);
      if (!r.ok) return setError(r.error ?? "No se ha podido enviar.");
      setTexto("");
      setRespondiendo(null);
      quitarPendiente();
      alEnviar?.();
      await Promise.all([cargarDetalle(conv), cargarLista()]);
    } catch {
      setError("No se ha podido enviar el archivo.");
    } finally {
      setSubiendo(false);
    }
  }

  async function enviarGif(g: ResultadoGif) {
    if (!abierta || enviando) return;
    setEnviando(true);
    setError("");
    setEmojis(false);
    const r = await enviarMensaje(abierta, "", undefined, { url: g.url, sticker: panel === "sticker" }, respondiendo?.id);
    setEnviando(false);
    if (!r.ok) return setError(r.error ?? "No se ha podido enviar.");
    setRespondiendo(null);
    await Promise.all([cargarDetalle(abierta), cargarLista()]);
  }

  function elegirArchivo(acepta: string) {
    setMenuClip(false);
    const campo = selectorArchivo.current;
    if (!campo) return;
    campo.accept = acepta;
    campo.click();
  }

  function alElegirArchivo(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;
    if (archivo.size > MAX_ADJUNTO) return setError("El archivo pesa más de 25 MB.");
    setError("");
    quitarPendiente();
    setPendiente({ archivo, vista: archivo.type.startsWith("image/") ? URL.createObjectURL(archivo) : null }); // se queda listo; se envía al pulsar Enviar
    requestAnimationFrame(() => cajaTexto.current?.focus());
  }

  async function empezarGrabacion() {
    setError("");
    setEmojis(false);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return setError("Este navegador no permite grabar audio.");
    try {
      const flujo = await navigator.mediaDevices.getUserMedia({ audio: true });
      const formato = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((f) => MediaRecorder.isTypeSupported(f));
      const rec = new MediaRecorder(flujo, formato ? { mimeType: formato } : undefined);
      trozos.current = [];
      descartar.current = false;
      rec.ondataavailable = (ev) => ev.data.size > 0 && trozos.current.push(ev.data);
      rec.onstop = () => {
        flujo.getTracks().forEach((p) => p.stop());
        if (reloj.current) clearInterval(reloj.current);
        setGrabando(false);
        if (descartar.current || trozos.current.length === 0) return;
        const mime = (rec.mimeType || formato || "audio/webm").split(";")[0];
        const ext = mime.includes("mp4") ? "m4a" : "webm";
        void subirYEnviar(new File(trozos.current, `voz.${ext}`, { type: mime }), true);
      };
      grabadora.current = rec;
      rec.start();
      setSegundos(0);
      setGrabando(true);
      reloj.current = setInterval(() => {
        setSegundos((s) => {
          if (s + 1 >= MAX_GRABACION && grabadora.current?.state === "recording") grabadora.current.stop();
          return s + 1;
        });
      }, 1000);
    } catch {
      setError("No tengo permiso para usar el micrófono. Actívalo en el navegador y vuelve a intentarlo.");
    }
  }

  function terminarGrabacion(enviarla: boolean) {
    descartar.current = !enviarla;
    if (grabadora.current && grabadora.current.state !== "inactive") grabadora.current.stop();
  }

  const palabra = buscarMsg.trim().toLowerCase();
  const claveDia = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" }); // 2026-12-08
  const buscando = !!palabra || !!desde || !!hasta;
  const vistos = detalle
    ? buscando
      ? detalle.mensajes.filter((m) => (!palabra || (m.texto ?? "").toLowerCase().includes(palabra)) && (!desde || claveDia(m.creadoEn) >= desde) && (!hasta || claveDia(m.creadoEn) <= hasta))
      : detalle.mensajes
    : [];

  async function programar() {
    if (!abierta || (!texto.trim() && !pendiente)) return;
    setError("");
    let adjunto: { ruta: string; nombre: string } | undefined;
    if (pendiente) {
      setSubiendo(true);
      try {
        const subido = await subirArchivo(abierta, pendiente.archivo, false);
        if (!subido) return;
        adjunto = subido;
      } catch {
        return setError("No se ha podido subir el archivo.");
      } finally {
        setSubiendo(false);
      }
    }
    const r = await programarMensaje(abierta, texto, cuando ? new Date(cuando).toISOString() : "", adjunto);
    if (!r.ok) return setError(r.error ?? "No se ha podido programar.");
    setTexto("");
    setCuando("");
    quitarPendiente();
    setProgramando(false);
    setVerProgs(true);
    setProgs(await obtenerProgramados(abierta));
  }

  const horaCompleta = (iso: string) => new Date(iso).toLocaleString("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });
  function alternarBusqueda() {
    const abrir = !verBuscarMsg;
    setVerBuscarMsg(abrir);
    setBuscarMsg("");
    setVerFechas(false);
    setDesde("");
    setHasta("");
    limite.current = abrir ? 1500 : 150; // al buscar se miran más mensajes antiguos
    if (abrir && abierta) void cargarDetalle(abierta);
  }

  async function abrirInfo() {
    if (!detalle) return;
    if (detalle.tipo === "grupo") return setVerMiembros((v) => !v);
    setVerInfo(true);
    setVerArchivos(true); // «Ver archivos» sale ya pulsado
    limite.current = 1500; // para encontrar también los archivos antiguos
    if (abierta) void cargarDetalle(abierta);
    if (detalle.otro && !fotoOtro) obtenerFotos([detalle.otro.id]).then((m) => setFotoOtro(m[detalle.otro!.id] ?? null)).catch(() => {});
  }
  const visibles = (lista ?? []).filter((c) => (pestana === "grupos" ? c.tipo === "grupo" : pestana === "sin-leer" ? c.sinLeer > 0 : true)).filter((c) => c.nombre.toLowerCase().includes(busqueda.trim().toLowerCase()));
  const totalSinLeer = (lista ?? []).reduce((s, c) => s + c.sinLeer, 0);
  // Avisa a la barra lateral para que su etiqueta de Chats baje al leer una conversación.
  useEffect(() => {
    if (lista) window.dispatchEvent(new CustomEvent(EVENTO_SIN_LEER, { detail: totalSinLeer }));
  }, [lista, totalSinLeer]);

  return (
    <div className={`${figtree.className} ${styles.contenedor} ${abierta ? styles.conConversacion : ""} ${compacto ? styles.compacto : ""}`}>
      {/* ---- Lista ---- */}
      <aside className={styles.lista} aria-label="Conversaciones">
        <div className={styles.listaCabeza}>
          <div className={styles.buscador}>
            <Icono nombre="lupa" tamano={15} />
            <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar" aria-label="Buscar conversación" />
          </div>
          {esEntrenador && (
            <button data-crear="" type="button" className={styles.botonPrincipal} onClick={() => setNuevo(true)}>
              + Crear
            </button>
          )}
        </div>
        <div className={styles.pestanas} role="tablist">
          {(["todos", "sin-leer", "grupos"] as Pestana[]).map((p) => (
            <button key={p} type="button" role="tab" aria-selected={pestana === p} className={pestana === p ? styles.pestanaActiva : styles.pestana} onClick={() => setPestana(p)}>
              {p === "todos" ? "Todos" : p === "sin-leer" ? `No leídos${totalSinLeer ? ` (${totalSinLeer})` : ""}` : "Grupos"}
            </button>
          ))}
        </div>
        <ul className={styles.filas}>
          {lista === null && <li className={styles.vacio}>
              <Cargando />
            </li>}
          {lista !== null && visibles.length === 0 && <li className={styles.vacio}>{busqueda ? "Nada que coincida." : pestana === "sin-leer" ? "No tienes mensajes sin leer." : esEntrenador ? "Aún no hay conversaciones. Crea la primera con «Nuevo»." : "Todavía no tienes conversaciones."}</li>}
          {visibles.map((c) => (
            <li key={c.id}>
              <button type="button" className={`${styles.fila} ${abierta === c.id ? styles.filaActiva : ""}`} onClick={() => abrir(c.id)}>
                {c.tipo === "grupo" ? (
                  <span className={styles.iconoGrupo} aria-hidden="true">
                    <Icono nombre="usuarios" tamano={16} />
                  </span>
                ) : (
                  <Avatar nombre={c.nombre} tamano={36} />
                )}
                <span className={styles.filaTexto}>
                  <span className={styles.filaArriba}>
                    <strong className={c.sinLeer ? styles.nombreSinLeer : undefined}>
                      {c.nombre}
                      {enLinea(c.vistoEn) && <i className={styles.puntoEnLinea} title="En línea" aria-label="En línea" />}
                    </strong>
                    <small>{c.ultimoTexto ? cortoLista(c.ultimoEn) : ""}</small>
                  </span>
                  <span className={styles.filaAbajo}>
                    <span className={styles.vista}>{c.ultimoTexto ? <ConEmojis texto={c.ultimoTexto} /> : "Sin mensajes todavía"}</span>
                    {c.sinLeer > 0 && <span className={`${styles.contador} ${c.sinLeer <= 9 ? styles.unaCifra : ""}`}>{c.sinLeer > 9 ? "9+" : c.sinLeer}</span>}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      {/* ---- Conversación ---- */}
      <section className={styles.conversacion} aria-label="Conversación">
        {!abierta && <div className={styles.elige}>Elige una conversación para empezar.</div>}
        {abierta && !detalle && <div className={styles.elige}>
            <Cargando />
          </div>}
        {abierta && detalle && (
          <>
            <header className={styles.cabeza}>
              <button type="button" className={styles.volver} onClick={() => setAbierta(null)} aria-label="Volver a la lista">
                <span aria-hidden="true">‹</span>
              </button>
              <button type="button" className={styles.cabezaInfo} onClick={abrirInfo} aria-label={detalle.tipo === "grupo" ? "Ver las personas del grupo" : `Ver los datos de ${detalle.nombre}`}>
                {detalle.tipo === "grupo" ? (
                  <span className={styles.iconoGrupo} aria-hidden="true">
                    <Icono nombre="usuarios" tamano={16} />
                  </span>
                ) : (
                  <Avatar nombre={detalle.nombre} tamano={36} />
                )}
                <div className={styles.cabezaTexto}>
                  <strong>{detalle.nombre}</strong>
                  {detalle.tipo === "grupo" && <small>{detalle.miembros.length} personas</small>}
                  {detalle.tipo === "privada" && textoEstado(detalle.vistoEn) && <small className={enLinea(detalle.vistoEn) ? styles.enLinea : undefined}>{textoEstado(detalle.vistoEn)}</small>}
                </div>
              </button>
              <button type="button" className={styles.botonIcono} onClick={alternarBusqueda} aria-label="Buscar en la conversación" aria-expanded={verBuscarMsg} title="Buscar en la conversación">
                <Icono nombre="lupa" tamano={18} />
              </button>
              {detalle.tipo === "grupo" && (
                <button type="button" className={styles.botonSuave} onClick={() => setVerMiembros((v) => !v)} aria-expanded={verMiembros}>
                  Personas
                </button>
              )}
            </header>

            {verBuscarMsg && (
              <div className={styles.buscadorMensajes}>
                <div className={styles.buscador}>
                  <Icono nombre="lupa" tamano={15} />
                  <input autoFocus value={buscarMsg} onChange={(e) => setBuscarMsg(e.target.value)} placeholder="Buscar una palabra en esta conversación" aria-label="Buscar una palabra en esta conversación" autoComplete="off" />
                  {buscando && <small>{vistos.length} {vistos.length === 1 ? "resultado" : "resultados"}</small>}
                  <button type="button" className={`${styles.botonIcono} ${verFechas || desde || hasta ? styles.botonIconoActivo : ""}`} onClick={() => setVerFechas((v) => !v)} aria-label="Buscar por fechas" aria-expanded={verFechas} title="Buscar por fechas">
                    <Ic>
                      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
                      <path d="M3.5 10h17M8 3v4M16 3v4" />
                    </Ic>
                  </button>
                </div>
                {verFechas && (
                  <div className={styles.fechasBusqueda}>
                    <label>
                      Desde
                      <input type="date" value={desde} max={hasta || undefined} onChange={(e) => setDesde(e.target.value)} />
                    </label>
                    <label>
                      Hasta
                      <input type="date" value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} />
                    </label>
                    {(desde || hasta) && (
                      <button type="button" className={styles.botonSuave} onClick={() => (setDesde(""), setHasta(""))}>
                        Quitar fechas
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {verMiembros && detalle.tipo === "grupo" && (
              <ul className={styles.miembros}>
                {detalle.miembros.map((m) => (
                  <li key={m.id}>
                    <span>
                      {m.nombre}
                      {m.silenciado && <em> · silenciado/a</em>}
                    </span>
                    {detalle.esEntrenador && m.id !== detalle.yoId && (
                      <button type="button" className={styles.botonSuave} onClick={async () => (await silenciar(detalle.id, m.id, !m.silenciado), cargarDetalle(detalle.id))}>
                        {m.silenciado ? "Quitar silencio" : "Silenciar"}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <div
              ref={zonaMensajes}
              className={styles.mensajes}
              role="log"
              aria-live="polite"
              onLoadCapture={abajo}
              onLoadedMetadataCapture={abajo}
              onScroll={(e) => {
                const z = e.currentTarget;
                pegado.current = z.scrollHeight - z.scrollTop - z.clientHeight < 80;
              }}
            >
              {detalle.mensajes.length === 0 && <p className={styles.vacio}>Todavía no hay mensajes. Escribe el primero.</p>}
              {buscando && vistos.length === 0 && <p className={styles.vacio}>{palabra ? `Ningún mensaje contiene «${buscarMsg.trim()}»${desde || hasta ? " en esas fechas" : ""}.` : "No hay mensajes en esas fechas."}</p>}
              {vistos.map((m, i) => {
                const previo = vistos[i - 1];
                const nuevoDia = !previo || dia(previo.creadoEn) !== dia(m.creadoEn);
                const mostrarAutor = detalle.tipo === "grupo" && !m.mio && (nuevoDia || previo?.autorId !== m.autorId);
                return (
                  <div key={m.id}>
                    {nuevoDia && <div className={styles.dia}>{dia(m.creadoEn)}</div>}
                    <div className={`${styles.burbujaFila} ${m.mio ? styles.mio : ""}`}>
                      <div className={`${styles.burbuja} ${m.mio ? styles.burbujaMia : ""} ${m.adjunto && !m.texto && SIN_FONDO.includes(m.adjunto.tipo) ? styles.sinFondo : ""} ${m.adjunto?.tipo === "audio" ? styles.burbujaAudio : ""}`}>
                        {mostrarAutor && <span className={styles.autor}>{m.autor}</span>}
                        {m.respuesta && (
                          <div className={styles.citaMsg}>
                            <strong>{m.respuesta.mio ? "Tú" : m.respuesta.autor}</strong>
                            <span className={m.respuesta.borrado ? styles.citaBorrada : undefined}>{m.respuesta.texto}</span>
                          </div>
                        )}
                        {m.adjunto && <AdjuntoVista a={m.adjunto} avatar={detalle.tipo === "grupo" && !m.mio ? m.autor : undefined} alAbrir={m.adjunto.tipo === "imagen" ? () => setVisor(m.id) : undefined} />}
                        {m.texto && (
                          <p>
                            <ConEmojis texto={m.texto} />
                          </p>
                        )}
                        <small>
                          {m.editado && <em className={styles.editado}>editado </em>}
                          {hora(m.creadoEn)}
                          {m.mio && m.estado && <Ticks estado={m.estado} />}
                        </small>
                      </div>
                      {detalle.puedeEscribir && (
                        <button
                          type="button"
                          className={styles.borrar}
                          aria-label="Responder"
                          title="Responder"
                          onClick={() => {
                            setRespondiendo(m);
                            setBorrando(null);
                            cajaTexto.current?.focus();
                          }}
                        >
                          <Ic>
                            <path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 6 6v3" />
                          </Ic>
                        </button>
                      )}
                      {m.mio && m.texto && !m.adjunto?.url?.includes("giphy.com") && (
                        <button type="button" className={styles.borrar} aria-label="Editar mensaje" title="Editar" onClick={() => (setEditando({ id: m.id, texto: m.texto }), setBorrando(null))}>
                          <Ic>
                            <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                          </Ic>
                        </button>
                      )}
                      <button type="button" className={styles.borrar} aria-label="Eliminar mensaje" title="Eliminar" onClick={() => setBorrando(borrando === m.id ? null : m.id)}>
                        <Icono nombre="papelera" tamano={14} />
                      </button>
                    </div>
                    {editando?.id === m.id && (
                      <form
                        className={`${styles.editor} ${m.mio ? styles.confirmarMio : ""}`}
                        onSubmit={async (ev) => {
                          ev.preventDefault();
                          if (!editando) return;
                          const r = await editarMensaje(detalle.id, m.id, editando.texto);
                          if (!r.ok) return setError(r.error ?? "No se ha podido editar.");
                          setEditando(null);
                          await cargarDetalle(detalle.id);
                          void cargarLista();
                        }}
                      >
                        <textarea autoFocus rows={2} value={editando.texto} maxLength={MAX_TEXTO} onChange={(ev) => setEditando({ id: m.id, texto: ev.target.value })} aria-label="Editar el mensaje" />
                        <button type="submit" className={styles.botonPrincipal}>
                          Guardar
                        </button>
                        <button type="button" className={styles.botonSuave} onClick={() => setEditando(null)}>
                          Cancelar
                        </button>
                      </form>
                    )}
                    {borrando === m.id && (
                      <div className={`${styles.confirmarBorrado} ${m.mio ? styles.confirmarMio : ""}`} role="group" aria-label="Eliminar mensaje">
                        <span>¿Eliminar este mensaje?</span>
                        <button
                          type="button"
                          onClick={async () => {
                            setBorrando(null);
                            const r = await borrarMensaje(detalle.id, m.id, false);
                            if (!r.ok) setError(r.error ?? "No se ha podido eliminar.");
                            await cargarDetalle(detalle.id);
                            void cargarLista();
                          }}
                        >
                          Para mí
                        </button>
                        {(m.mio || detalle.esEntrenador) && (
                          <button
                            type="button"
                            className={styles.peligro}
                            onClick={async () => {
                              setBorrando(null);
                              const r = await borrarMensaje(detalle.id, m.id, true);
                              if (!r.ok) setError(r.error ?? "No se ha podido eliminar.");
                              await cargarDetalle(detalle.id);
                              void cargarLista();
                            }}
                          >
                            Para todos
                          </button>
                        )}
                        <button type="button" onClick={() => setBorrando(null)}>
                          Cancelar
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
              <div ref={fin} />
            </div>

            {detalle.puedeEscribir ? (
              <div className={styles.compositor} ref={compositor}>
                {progs.length > 0 && (
                  <div className={styles.programados}>
                    <button type="button" onClick={() => setVerProgs((v) => !v)} aria-expanded={verProgs}>
                      {progs.length} {progs.length === 1 ? "mensaje programado" : "mensajes programados"} {verProgs ? "▾" : "▸"}
                    </button>
                    {verProgs && (
                      <ul>
                        {progs.map((p) => (
                          <li key={p.id}>
                            <span>
                              <strong>{horaCompleta(p.enviarEn)}</strong>
                              <small>{p.texto || (p.adjunto ? `Archivo · ${p.adjunto}` : "")}</small>
                            </span>
                            <button
                              type="button"
                              className={styles.botonSuave}
                              onClick={async () => {
                                await cancelarProgramado(p.id);
                                if (abierta) setProgs(await obtenerProgramados(abierta));
                              }}
                            >
                              Cancelar
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
                {programando && (
                  <div className={styles.programar}>
                    <label>
                      Enviar el mensaje el
                      <input type="datetime-local" value={cuando} onChange={(e) => setCuando(e.target.value)} />
                    </label>
                    <button type="button" className={styles.botonPrincipal} onClick={programar} disabled={!cuando || (!texto.trim() && !pendiente) || subiendo}>
                      Programar
                    </button>
                    <button type="button" className={styles.botonSuave} onClick={() => setProgramando(false)}>
                      Cancelar
                    </button>
                  </div>
                )}
                {respondiendo && (
                  <div className={styles.cita}>
                    <span>
                      <small>Respondiendo a</small>
                      <strong>{respondiendo.mio ? "Ti" : respondiendo.autor}</strong>
                      <small>{respondiendo.texto || (respondiendo.adjunto ? "Archivo adjunto" : "")}</small>
                    </span>
                    <button type="button" onClick={() => setRespondiendo(null)} aria-label="Cancelar la respuesta">
                      ✕
                    </button>
                  </div>
                )}
                {cita && (
                  <div className={styles.cita}>
                    <span>
                      <small>Sobre</small>
                      <strong>{cita.titulo}</strong>
                      {cita.detalle && <small>{cita.detalle}</small>}
                    </span>
                    <button type="button" onClick={() => setCita(null)} aria-label="Quitar la cita">
                      ✕
                    </button>
                  </div>
                )}
                {pendiente && (
                  <div className={styles.pendiente}>
                    {pendiente.vista ? (
                      // eslint-disable-next-line @next/next/no-img-element -- vista previa local de la foto elegida
                      <img src={pendiente.vista} alt="" />
                    ) : (
                      <Icono nombre="documento" tamano={26} />
                    )}
                    <span>
                      <strong>{pendiente.archivo.name}</strong>
                      <small>{tamanoLegible(pendiente.archivo.size)} · escribe un mensaje si quieres y pulsa Enviar</small>
                    </span>
                    <button type="button" onClick={quitarPendiente} aria-label="Quitar el archivo" disabled={subiendo}>
                      ✕
                    </button>
                  </div>
                )}
                {emojis && (
                  <div className={styles.emojis} role="group" aria-label="Emojis y GIFs">
                    <div className={styles.panelPestanas} role="tablist">
                      {(
                        [
                          ["emoji", "Emojis"],
                          ["gif", "GIF"],
                        ] as const
                      ).map(([clave, texto]) => (
                        <button key={clave} type="button" role="tab" aria-selected={panel === clave} className={panel === clave ? styles.panelPestanaActiva : undefined} onClick={() => setPanel(clave)}>
                          {texto}
                        </button>
                      ))}
                    </div>
                    {panel !== "emoji" && <PanelGifs key={panel} sticker={panel === "sticker"} alElegir={enviarGif} />}
                    {panel === "emoji" && (
                      <>
                    <div className={styles.emojisCategorias} role="tablist">
                      {CATEGORIAS_EMOJI.map((c, i) => (
                        <button key={c.nombre} type="button" role="tab" aria-selected={categoria === i} aria-label={c.nombre} title={c.nombre} className={categoria === i ? styles.categoriaActiva : undefined} onClick={() => setCategoria(i)}>
                          <span className={styles.emoji}>{c.icono}</span>
                        </button>
                      ))}
                    </div>
                    <div className={styles.emojisRejilla}>
                      {CATEGORIAS_EMOJI[categoria].emojis.map((e) => (
                        <button key={e} type="button" onClick={() => ponEmoji(e)} aria-label={e}>
                          <span className={styles.emoji}>{e}</span>
                        </button>
                      ))}
                    </div>
                      </>
                    )}
                  </div>
                )}
                {menuClip && (
                  <div className={styles.menuClip} role="menu">
                    <button type="button" role="menuitem" onClick={() => elegirArchivo(ACEPTA.foto)}>
                      <Icono nombre="camara" tamano={18} /> Foto
                    </button>
                    <button type="button" role="menuitem" onClick={() => elegirArchivo(ACEPTA.video)}>
                      <Icono nombre="play" tamano={18} /> Vídeo
                    </button>
                    <button type="button" role="menuitem" onClick={() => elegirArchivo(ACEPTA.documento)}>
                      <Icono nombre="documento" tamano={18} /> Documento
                    </button>
                  </div>
                )}
                {grabando ? (
                  <div className={styles.escribir}>
                    <button type="button" className={styles.botonIcono} onClick={() => terminarGrabacion(false)} aria-label="Cancelar la grabación" title="Cancelar">
                      <Icono nombre="papelera" tamano={18} />
                    </button>
                    <span className={styles.grabando} role="status">
                      <i aria-hidden="true" /> Grabando {tiempo(segundos)}
                    </span>
                    <button type="button" className={styles.botonPrincipal} onClick={() => terminarGrabacion(true)}>
                      Enviar audio
                    </button>
                  </div>
                ) : (
                  <form className={styles.escribir} onSubmit={enviar}>
                    <button type="button" className={styles.botonIcono} onClick={() => (setEmojis((v) => !v), setMenuClip(false))} aria-label="Emojis" aria-expanded={emojis} disabled={subiendo}>
                      <Ic>
                        <circle cx="12" cy="12" r="9" />
                        <path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01" />
                      </Ic>
                    </button>
                    <button type="button" className={styles.botonIcono} onClick={() => (setMenuClip((v) => !v), setEmojis(false))} aria-label="Adjuntar foto, vídeo o documento" aria-expanded={menuClip} disabled={subiendo}>
                      <Ic>
                        <path d="m21 11-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l8-8" />
                      </Ic>
                    </button>
                    <input ref={selectorArchivo} type="file" hidden onChange={alElegirArchivo} />
                    <textarea
                      ref={cajaTexto}
                      value={texto}
                      onChange={(e) => setTexto(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          e.currentTarget.form?.requestSubmit();
                        }
                      }}
                      placeholder={subiendo ? "Enviando archivo…" : pendiente ? "Añade un mensaje (opcional)" : "Escribe un mensaje"}
                      aria-label="Escribe un mensaje"
                      rows={1}
                      maxLength={MAX_TEXTO}
                      disabled={subiendo}
                    />
                    {(texto.trim() || pendiente) && (
                      <button type="button" className={`${styles.botonIcono} ${programando ? styles.botonIconoActivo : ""}`} onClick={() => setProgramando((v) => !v)} aria-label="Programar el mensaje" aria-expanded={programando} title="Programar el mensaje">
                        <Ic>
                          <circle cx="12" cy="12" r="9" />
                          <path d="M12 7v5l3 2" />
                        </Ic>
                      </button>
                    )}
                    {texto.trim() || pendiente ? (
                      <button type="submit" className={styles.botonPrincipal} disabled={enviando || subiendo}>
                        Enviar
                      </button>
                    ) : (
                      <button type="button" className={styles.botonIcono} onClick={empezarGrabacion} aria-label="Grabar un audio" title="Grabar un audio" disabled={subiendo}>
                        <Ic>
                          <rect x="9" y="3" width="6" height="12" rx="3" />
                          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
                        </Ic>
                      </button>
                    )}
                  </form>
                )}
              </div>
            ) : (
              <p className={styles.silenciado}>Ahora mismo no puedes escribir en este chat.</p>
            )}
            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}
          </>
        )}
      </section>

      {verInfo && detalle?.tipo === "privada" && detalle.otro && (
        <div className={styles.fondo} onClick={() => (setVerInfo(false), setVerArchivos(false), (limite.current = verBuscarMsg ? 1500 : 150))}>
          <div className={`${styles.ventana} ${styles.ficha}`} role="dialog" aria-modal="true" aria-label={`Datos de ${detalle.otro.nombre}`} onClick={(ev) => ev.stopPropagation()}>
            <button type="button" className={styles.equis} onClick={() => (setVerInfo(false), setVerArchivos(false), (limite.current = verBuscarMsg ? 1500 : 150))} aria-label="Cerrar">
              ✕
            </button>
            <Avatar nombre={detalle.otro.nombre} url={fotoOtro} tamano={96} />
            <h2>{detalle.otro.nombre}</h2>
            {detalle.otro.correo && detalle.otro.correo !== detalle.otro.nombre && <p>{detalle.otro.correo}</p>}
            {textoEstado(detalle.vistoEn) && <small className={enLinea(detalle.vistoEn) ? styles.enLinea : undefined}>{textoEstado(detalle.vistoEn)}</small>}
            <div className={styles.acciones}>
              <button
                type="button"
                className={styles.botonSuave}
                onClick={() => {
                  const abrirLista = !verArchivos;
                  setVerArchivos(abrirLista);
                  limite.current = abrirLista || verBuscarMsg ? 1500 : 150; // para encontrar también los archivos antiguos
                  if (abrirLista && abierta) void cargarDetalle(abierta);
                }}
              >
                {verArchivos ? "Ocultar archivos" : "Ver archivos"}
              </button>
              {detalle.esEntrenador && (
                <Link href={`/admin/usuarios/${detalle.otro.id}`} className={styles.botonPrincipal} style={{ textDecoration: "none", display: "inline-grid", placeItems: "center" }}>
                  Ver perfil
                </Link>
              )}
            </div>
            {verArchivos && (
              <div className={styles.archivosDentro}>
                {(() => {
                  const con = detalle.mensajes.filter((m) => m.adjunto && ["imagen", "video", "archivo"].includes(m.adjunto.tipo));
                  if (con.length === 0) return <p className={styles.vacio}>Todavía no hay fotos ni archivos en este chat.</p>;
                  const mes = (iso: string) => {
                    const t = new Date(iso).toLocaleDateString("es-ES", { month: "long", year: "numeric", timeZone: "Europe/Madrid" });
                    return t.charAt(0).toUpperCase() + t.slice(1);
                  };
                  const grupos: { mes: string; items: typeof con }[] = [];
                  for (const m of [...con].reverse()) {
                    const nombreMes = mes(m.creadoEn);
                    const ultimo = grupos[grupos.length - 1];
                    if (ultimo && ultimo.mes === nombreMes) ultimo.items.push(m);
                    else grupos.push({ mes: nombreMes, items: [m] });
                  }
                  return grupos.map((g) => {
                    const fotos = g.items.filter((m) => m.adjunto!.tipo === "imagen" || m.adjunto!.tipo === "video");
                    const otros = g.items.filter((m) => m.adjunto!.tipo === "archivo");
                    return (
                      <section key={g.mes} className={styles.mesArchivos}>
                        <h3>{g.mes}</h3>
                        {fotos.length > 0 && (
                          <div className={styles.rejillaFotos}>
                            {fotos.map((m) => (
                              <button key={m.id} type="button" onClick={() => setVisor(m.id)} aria-label={`${m.adjunto!.tipo === "video" ? "Vídeo" : "Foto"} del ${dia(m.creadoEn)}`}>
                                {m.adjunto!.tipo === "video" ? (
                                  <>
                                    <video src={m.adjunto!.url} preload="metadata" muted playsInline />
                                    <i className={styles.insigniaVideo} aria-hidden="true">
                                      ▶
                                    </i>
                                  </>
                                ) : (
                                  // eslint-disable-next-line @next/next/no-img-element -- enlace temporal firmado
                                  <img src={m.adjunto!.url} alt="" loading="lazy" />
                                )}
                              </button>
                            ))}
                          </div>
                        )}
                        {otros.length > 0 && (
                          <ul className={styles.listaArchivos}>
                            {otros.map((m) => (
                              <li key={m.id}>
                                <a href={m.adjunto!.url} target="_blank" rel="noopener noreferrer">
                                  Archivo · {m.adjunto!.nombre}
                                </a>
                                <small>{dia(m.creadoEn)}</small>
                              </li>
                            ))}
                          </ul>
                        )}
                      </section>
                    );
                  });
                })()}
              </div>
            )}
          </div>
        </div>
      )}

      {visor && detalle && (
        <Visor
          medios={detalle.mensajes.filter((m) => m.adjunto && (m.adjunto.tipo === "imagen" || m.adjunto.tipo === "video"))}
          id={visor}
          cambiar={setVisor}
          cerrar={() => setVisor(null)}
        />
      )}

      {nuevo && esEntrenador && (
        <NuevaConversacion
          alAbrir={async (id) => {
            setNuevo(false);
            await cargarLista();
            abrir(id);
          }}
          alCerrar={() => setNuevo(false)}
        />
      )}
    </div>
  );
}

// Ventana para empezar un chat privado o crear un grupo.
function NuevaConversacion({ alAbrir, alCerrar }: { alAbrir: (id: string) => void; alCerrar: () => void }) {
  const [alumnos, setAlumnos] = useState<AlumnoOpcion[] | null>(null);
  const [modo, setModo] = useState<"privada" | "grupo">("privada");
  const [nombre, setNombre] = useState("");
  const [buscar, setBuscar] = useState("");
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    alumnosParaChat().then(setAlumnos).catch(() => setAlumnos([]));
  }, []);

  const filtrados = (alumnos ?? []).filter((a) => `${a.nombre} ${a.correo ?? ""}`.toLowerCase().includes(buscar.trim().toLowerCase()));
  const alternar = (id: string) => setElegidos((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));

  async function crear() {
    setOcupado(true);
    setError("");
    const r = modo === "privada" ? await abrirPrivado(elegidos[0] ?? "") : await crearGrupo(nombre, elegidos);
    setOcupado(false);
    if (!r.ok || !r.id) return setError(r.error ?? "No se ha podido crear.");
    alAbrir(r.id);
  }

  return (
    <div className={styles.fondo} onClick={alCerrar}>
      <div className={styles.ventana} role="dialog" aria-modal="true" aria-label="Nueva conversación" onClick={(e) => e.stopPropagation()}>
        <h2>Nueva conversación</h2>
        <div className={styles.pestanas} role="tablist">
          <button type="button" role="tab" aria-selected={modo === "privada"} className={modo === "privada" ? styles.pestanaActiva : styles.pestana} onClick={() => (setModo("privada"), setElegidos((l) => l.slice(0, 1)))}>
            Privada
          </button>
          <button type="button" role="tab" aria-selected={modo === "grupo"} className={modo === "grupo" ? styles.pestanaActiva : styles.pestana} onClick={() => setModo("grupo")}>
            Grupo
          </button>
        </div>
        {modo === "grupo" && <input className={styles.campo} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre del grupo" maxLength={80} aria-label="Nombre del grupo" />}
        <input className={styles.campo} value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar por nombre o correo" aria-label="Buscar persona" />
        <ul className={styles.alumnos}>
          {alumnos === null && <li className={styles.vacio}>
              <Cargando />
            </li>}
          {alumnos !== null && filtrados.length === 0 && <li className={styles.vacio}>No hay personas.</li>}
          {filtrados.map((a) => (
            <li key={a.id}>
              <label>
                <input type={modo === "privada" ? "radio" : "checkbox"} name="alumno" checked={elegidos.includes(a.id)} onChange={() => (modo === "privada" ? setElegidos([a.id]) : alternar(a.id))} />
                <span>
                  {a.nombre}
                  {a.correo && a.correo !== a.nombre && <small style={{ display: "block", opacity: 0.7 }}>{a.correo}</small>}
                </span>
              </label>
            </li>
          ))}
        </ul>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.acciones}>
          <button type="button" className={styles.botonSuave} onClick={alCerrar}>
            Cancelar
          </button>
          <button type="button" className={styles.botonPrincipal} onClick={crear} disabled={ocupado || elegidos.length === 0 || (modo === "grupo" && !nombre.trim())}>
            {modo === "privada" ? "Abrir chat" : `Crear grupo (${elegidos.length})`}
          </button>
        </div>
      </div>
    </div>
  );
}

"use server";

import { requireAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { MAX_ADJUNTO, MAX_TEXTO, type AlumnoOpcion, type Programado, type ConversacionFila, type DetalleConversacion, type Resultado, type ResultadoGif, type TipoAdjunto } from "./tipos";

// Acciones del chat. Todas comprueban en el servidor quién llama y si pertenece a la conversación;
// las escrituras usan la clave de servicio, así que NUNCA se fía de lo que mande el navegador.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIMITE_MENSAJES = 8; // por persona cada 10 segundos (freno contra envíos en bucle)
const CUBO = "chat"; // almacén privado de adjuntos
const HORAS_ENLACE = 12; // cuánto dura el enlace temporal de un adjunto

// Qué archivos se aceptan. El tipo y el formato los decide el servidor por la extensión, no el navegador.
const FORMATOS: Record<string, { tipo: TipoAdjunto; mime: string }> = {
  jpg: { tipo: "imagen", mime: "image/jpeg" },
  jpeg: { tipo: "imagen", mime: "image/jpeg" },
  png: { tipo: "imagen", mime: "image/png" },
  webp: { tipo: "imagen", mime: "image/webp" },
  gif: { tipo: "imagen", mime: "image/gif" },
  mp4: { tipo: "video", mime: "video/mp4" },
  webm: { tipo: "video", mime: "video/webm" },
  mov: { tipo: "video", mime: "video/quicktime" },
  weba: { tipo: "audio", mime: "audio/webm" },
  mp3: { tipo: "audio", mime: "audio/mpeg" },
  m4a: { tipo: "audio", mime: "audio/mp4" },
  ogg: { tipo: "audio", mime: "audio/ogg" },
  wav: { tipo: "audio", mime: "audio/wav" },
  aac: { tipo: "audio", mime: "audio/aac" },
  pdf: { tipo: "archivo", mime: "application/pdf" },
  txt: { tipo: "archivo", mime: "text/plain" },
  csv: { tipo: "archivo", mime: "text/csv" },
  zip: { tipo: "archivo", mime: "application/zip" },
  doc: { tipo: "archivo", mime: "application/msword" },
  docx: { tipo: "archivo", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
  xls: { tipo: "archivo", mime: "application/vnd.ms-excel" },
  xlsx: { tipo: "archivo", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
  ppt: { tipo: "archivo", mime: "application/vnd.ms-powerpoint" },
  pptx: { tipo: "archivo", mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation" },
};
const RUTA_ADJUNTO = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.[a-z0-9]{2,5}$/i;
const TEXTO_ADJUNTO: Record<TipoAdjunto, string> = { imagen: "📷 Foto", video: "🎥 Vídeo", audio: "🎤 Audio", archivo: "📎 Archivo", gif: "GIF", sticker: "Sticker" };
// Solo se aceptan GIFs y stickers que vengan de Giphy (el enlace llega del navegador y no se da por bueno).
const ENLACE_GIPHY = /^https:\/\/(media\d*|i)\.giphy\.com\/[\w\-./=]+$/;

async function quienSoy(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return (data?.claims?.sub as string | undefined) ?? null;
}

const nombreDe = (p: { nombre?: string | null; apellidos?: string | null; email?: string | null } | undefined) => [p?.nombre, p?.apellidos].filter(Boolean).join(" ").trim() || p?.email || "Sin nombre";

// ¿Esta persona está en la conversación? Devuelve su fila de participante (o null).
async function miParticipacion(convId: string, userId: string) {
  const { data } = await createAdminClient().from("chat_participantes").select("leido_hasta, silenciado").eq("conversacion_id", convId).eq("user_id", userId).maybeSingle();
  return data as { leido_hasta: string; silenciado: boolean } | null;
}

// Lista de conversaciones de la persona, la más reciente primero, con mensajes sin leer.
export async function obtenerConversaciones(): Promise<ConversacionFila[]> {
  const yo = await quienSoy();
  if (!yo) return [];
  const admin = createAdminClient();
  await admin.rpc("enviar_chat_programados"); // los programados que ya tocan (si falta el archivo 116, no hace nada)
  const { data: mias } = await admin.from("chat_participantes").select("conversacion_id, leido_hasta").eq("user_id", yo);
  const lecturas = new Map((mias ?? []).map((m) => [m.conversacion_id as string, m.leido_hasta as string]));
  if (lecturas.size === 0) return [];

  const ids = [...lecturas.keys()];
  const [{ data: convs }, { data: msgs }, { data: ocultosYo }] = await Promise.all([
    admin.from("chat_conversaciones").select("id, tipo, nombre, entrenador_id, alumno_id, ultimo_mensaje_en").in("id", ids),
    admin.from("chat_mensajes").select("id, conversacion_id, autor_id, texto, creado_en, adjunto_tipo").in("conversacion_id", ids).is("borrado_en", null).order("creado_en", { ascending: false }).limit(600),
    admin.from("chat_mensajes_ocultos").select("mensaje_id").eq("user_id", yo), // si falta la tabla (archivo 114), sale vacío
  ]);
  const ocultosMios = new Set((ocultosYo ?? []).map((o) => o.mensaje_id as string));

  // Nombre de la otra persona en las privadas.
  const otros = new Set<string>();
  for (const c of convs ?? []) if (c.tipo === "privada") otros.add(c.entrenador_id === yo ? (c.alumno_id as string) : (c.entrenador_id as string));
  const { data: perfiles } = otros.size ? await admin.from("profiles").select("id, nombre, apellidos, email").in("id", [...otros]) : { data: [] };
  const nombres = new Map((perfiles ?? []).map((p) => [p.id as string, nombreDe(p)]));

  // Última conexión de cada una (archivo 136): si falta la columna, sale vacío.
  const { data: vistos } = otros.size ? await admin.from("profiles").select("id, visto_en").in("id", [...otros]) : { data: [] };
  const visto = new Map((vistos ?? []).map((p) => [p.id as string, (p.visto_en as string | null) ?? null]));

  const filas: ConversacionFila[] = (convs ?? []).map((c) => {
    const suyos = (msgs ?? []).filter((m) => m.conversacion_id === c.id && !ocultosMios.has(m.id as string));
    const desde = lecturas.get(c.id as string) ?? "";
    return {
      id: c.id as string,
      tipo: c.tipo as "privada" | "grupo",
      nombre: c.tipo === "grupo" ? ((c.nombre as string) ?? "Grupo") : (nombres.get(c.entrenador_id === yo ? (c.alumno_id as string) : (c.entrenador_id as string)) ?? "Chat"),
      ultimoTexto: (suyos[0]?.texto as string | undefined) || TEXTO_ADJUNTO[suyos[0]?.adjunto_tipo as TipoAdjunto] || "",
      ultimoEn: (suyos[0]?.creado_en as string | undefined) ?? (c.ultimo_mensaje_en as string),
      sinLeer: suyos.filter((m) => m.autor_id !== yo && (m.creado_en as string) > desde).length,
      vistoEn: c.tipo === "privada" ? (visto.get(c.entrenador_id === yo ? (c.alumno_id as string) : (c.entrenador_id as string)) ?? null) : null,
    };
  });
  return filas.sort((a, b) => (a.ultimoEn < b.ultimoEn ? 1 : -1));
}

// Los mensajes de una conversación (los últimos 150). Al abrirla se marca como leída.
export async function obtenerConversacion(convId: string, limite = 150): Promise<DetalleConversacion | null> {
  const tope = Number.isInteger(limite) ? Math.min(Math.max(limite, 20), 2000) : 150;
  const yo = await quienSoy();
  if (!yo || !UUID.test(convId)) return null;
  const mia = await miParticipacion(convId, yo);
  if (!mia) return null;

  const admin = createAdminClient();
  await admin.rpc("enviar_chat_programados");
  const [{ data: conv }, todos, { data: parts }] = await Promise.all([
    admin.from("chat_conversaciones").select("id, tipo, nombre, entrenador_id, alumno_id").eq("id", convId).maybeSingle(),
    leerMensajes(convId, tope),
    admin.from("chat_participantes").select("user_id, silenciado, leido_hasta").eq("conversacion_id", convId),
  ]);
  if (!conv) return null;

  // Lo que esta persona ha borrado «para mí» no se le muestra.
  const { data: ocultosYo } = todos.length ? await admin.from("chat_mensajes_ocultos").select("mensaje_id").eq("user_id", yo).in("mensaje_id", todos.map((m) => m.id)) : { data: [] };
  const ocultosMios = new Set((ocultosYo ?? []).map((o) => o.mensaje_id as string));
  const msgs = todos.filter((m) => !ocultosMios.has(m.id));

  // Los mensajes a los que se responde (aunque sean antiguos o se hayan borrado para todos).
  const idsRef = [...new Set(msgs.map((m) => m.respuesta_a).filter((x): x is string => !!x))];
  const { data: refs } = idsRef.length ? await admin.from("chat_mensajes").select("id, autor_id, texto, adjunto_tipo, borrado_en").in("id", idsRef) : { data: [] };
  const referidos = new Map((refs ?? []).map((r) => [r.id as string, r]));

  const idsPerfil = [...new Set([...(parts ?? []).map((p) => p.user_id as string), ...msgs.map((m) => m.autor_id as string).filter(Boolean), ...(refs ?? []).map((r) => r.autor_id as string).filter(Boolean)])];
  const { data: perfiles } = await admin.from("profiles").select("id, nombre, apellidos, email").in("id", idsPerfil);
  const nombres = new Map((perfiles ?? []).map((p) => [p.id as string, nombreDe(p)]));
  const correos = new Map((perfiles ?? []).map((p) => [p.id as string, (p.email as string | null) ?? ""]));

  await admin.from("chat_participantes").update({ leido_hasta: new Date().toISOString() }).eq("conversacion_id", convId).eq("user_id", yo);

  // Enlaces temporales de los adjuntos (solo se dan a quien está en la conversación).
  const rutas = msgs.map((m) => m.adjunto_ruta as string | null).filter((r): r is string => !!r);
  const enlaces = new Map<string, string>();
  if (rutas.length) {
    const { data: firmadas } = await admin.storage.from(CUBO).createSignedUrls(rutas, HORAS_ENLACE * 3600);
    for (const f of firmadas ?? []) if (f.path && f.signedUrl) enlaces.set(f.path, f.signedUrl);
  }

  // Estado de mis mensajes: leído (la otra persona abrió el chat), entregado (la otra persona ha abierto la app después) o solo enviado.
  const otrosIds = (parts ?? []).map((p) => p.user_id as string).filter((id) => id !== yo);
  const { data: vistosOtros } = otrosIds.length ? await admin.from("profiles").select("id, visto_en").in("id", otrosIds) : { data: [] };
  const vistoDe = new Map((vistosOtros ?? []).map((p) => [p.id as string, p.visto_en ? Date.parse(p.visto_en as string) : 0]));
  const leidoDe = new Map((parts ?? []).map((p) => [p.user_id as string, p.leido_hasta ? Date.parse(p.leido_hasta as string) : 0]));
  const estadoDe = (creado: string): "enviado" | "entregado" | "leido" => {
    const t = Date.parse(creado);
    if (otrosIds.length === 0) return "enviado";
    if (otrosIds.every((id) => (leidoDe.get(id) ?? 0) >= t)) return "leido";
    if (otrosIds.every((id) => (leidoDe.get(id) ?? 0) >= t || (vistoDe.get(id) ?? 0) >= t)) return "entregado";
    return "enviado";
  };

  const otra = conv.entrenador_id === yo ? (conv.alumno_id as string) : (conv.entrenador_id as string);
  const { data: vistoD } = conv.tipo === "privada" ? await admin.from("profiles").select("visto_en").eq("id", otra).maybeSingle() : { data: null };
  return {
    vistoEn: ((vistoD as { visto_en?: string | null } | null)?.visto_en ?? null),
    id: convId,
    tipo: conv.tipo as "privada" | "grupo",
    nombre: conv.tipo === "grupo" ? ((conv.nombre as string) ?? "Grupo") : (nombres.get(otra) ?? "Chat"),
    yoId: yo,
    esEntrenador: conv.entrenador_id === yo,
    puedeEscribir: !mia.silenciado,
    mensajes: msgs
      .reverse()
      .map((m) => ({ id: m.id as string, autorId: m.autor_id as string | null, autor: nombres.get(m.autor_id as string) ?? "Alguien", texto: m.texto as string,
        creadoEn: m.creado_en as string,
        mio: m.autor_id === yo,
        estado: m.autor_id === yo ? estadoDe(m.creado_en as string) : undefined,
        editado: !!m.editado_en,
        respuesta: citaDe(m.respuesta_a, referidos, nombres, yo),
        adjunto: m.gif_url ? { tipo: m.adjunto_tipo as TipoAdjunto, nombre: m.adjunto_tipo === "sticker" ? "Sticker" : "GIF", bytes: 0, url: m.gif_url as string } : m.adjunto_ruta && enlaces.get(m.adjunto_ruta as string) ? { tipo: m.adjunto_tipo as TipoAdjunto, nombre: (m.adjunto_nombre as string) ?? "archivo", bytes: (m.adjunto_bytes as number) ?? 0, url: enlaces.get(m.adjunto_ruta as string)! } : undefined,
      })),
    otro: conv.tipo === "privada" ? { id: otra, nombre: nombres.get(otra) ?? "Chat", correo: correos.get(otra) ?? "" } : undefined,
    miembros: (parts ?? []).map((p) => ({ id: p.user_id as string, nombre: nombres.get(p.user_id as string) ?? "Sin nombre", silenciado: !!p.silenciado })),
  };
}

type FilaMensaje = { id: string; autor_id: string | null; texto: string; creado_en: string; adjunto_ruta: string | null; adjunto_tipo: string | null; adjunto_nombre: string | null; adjunto_bytes: number | null; gif_url: string | null; respuesta_a?: string | null; editado_en?: string | null };
const COLUMNAS_MENSAJE = "id, autor_id, texto, creado_en, adjunto_ruta, adjunto_tipo, adjunto_nombre, adjunto_bytes, gif_url";

// Los últimos 150 mensajes. Si todavía falta la columna de respuestas (archivo 114), se leen sin ella.
async function leerMensajes(convId: string, limite: number): Promise<FilaMensaje[]> {
  const admin = createAdminClient();
  const consulta = (columnas: string) => admin.from("chat_mensajes").select(columnas).eq("conversacion_id", convId).is("borrado_en", null).order("creado_en", { ascending: false }).limit(limite);
  for (const extra of [", respuesta_a, editado_en", ", respuesta_a", ""]) {
    const r = await consulta(COLUMNAS_MENSAJE + extra);
    if (!r.error) return (r.data ?? []) as unknown as FilaMensaje[];
  }
  return [];
}

type Referido = { id: unknown; autor_id: unknown; texto: unknown; adjunto_tipo: unknown; borrado_en: unknown };
function citaDe(id: string | null | undefined, referidos: Map<string, Referido>, nombres: Map<string, string>, yo: string) {
  const r = id ? referidos.get(id) : undefined;
  if (!r) return undefined;
  const borrado = !!r.borrado_en;
  return {
    id: r.id as string,
    autor: nombres.get(r.autor_id as string) ?? "Alguien",
    texto: borrado ? "Mensaje eliminado" : (r.texto as string) || TEXTO_ADJUNTO[r.adjunto_tipo as TipoAdjunto] || "",
    mio: r.autor_id === yo,
    borrado,
  };
}

// Paso 1 de enviar un archivo: el servidor comprueba quién eres y qué archivo es, y da permiso para subirlo.
// (El archivo va directo al almacén; no pasa por aquí, así los vídeos grandes no atascan el servidor.)
export async function prepararAdjunto(convId: string, nombre: string, tamano: number, esVoz: boolean): Promise<{ ok: boolean; error?: string; ruta?: string; token?: string; mime?: string }> {
  const yo = await quienSoy();
  if (!yo || !UUID.test(convId)) return { ok: false, error: "No se ha podido subir el archivo." };
  const mia = await miParticipacion(convId, yo);
  if (!mia) return { ok: false, error: "No formas parte de esta conversación." };
  if (mia.silenciado) return { ok: false, error: "Ahora mismo no puedes escribir en este chat." };

  let ext = (String(nombre ?? "").split(".").pop() ?? "").toLowerCase();
  if (esVoz && ext === "webm") ext = "weba"; // las notas de voz grabadas en WebM se guardan como audio
  const formato = FORMATOS[ext];
  if (!formato) return { ok: false, error: "Ese tipo de archivo no se puede enviar. Prueba con una foto, un vídeo, un audio, un PDF o un documento." };
  if (!Number.isFinite(tamano) || tamano <= 0) return { ok: false, error: "El archivo está vacío." };
  if (tamano > MAX_ADJUNTO) return { ok: false, error: "El archivo pesa más de 25 MB." };

  const ruta = `${convId}/${crypto.randomUUID()}.${ext}`;
  const { data, error } = await createAdminClient().storage.from(CUBO).createSignedUploadUrl(ruta);
  if (error || !data) return { ok: false, error: "No se ha podido preparar la subida." };
  return { ok: true, ruta, token: data.token, mime: formato.mime };
}

export type AdjuntoEnvio = { ruta: string; nombre: string };

type DatosAdjunto = { adjunto_ruta: string; adjunto_tipo: TipoAdjunto; adjunto_nombre: string; adjunto_bytes: number };

// Comprueba que el archivo es de ESTA conversación y existe de verdad en el almacén.
async function validarAdjunto(admin: ReturnType<typeof createAdminClient>, convId: string, adjunto: AdjuntoEnvio): Promise<{ ok: true; datos: DatosAdjunto } | { ok: false; error: string }> {
  const ruta = String(adjunto.ruta ?? "");
  const formato = FORMATOS[ruta.split(".").pop()?.toLowerCase() ?? ""];
  if (!RUTA_ADJUNTO.test(ruta) || !ruta.startsWith(convId + "/") || !formato) return { ok: false, error: "No se ha podido enviar el archivo." };
  const nombreArchivo = ruta.slice(convId.length + 1);
  const { data: encontrado } = await admin.storage.from(CUBO).list(convId, { search: nombreArchivo, limit: 1 });
  const archivo = encontrado?.find((f) => f.name === nombreArchivo);
  if (!archivo) return { ok: false, error: "El archivo no se ha subido bien. Inténtalo otra vez." };
  const bytes = Number((archivo.metadata as { size?: number } | null)?.size ?? 0);
  if (bytes > MAX_ADJUNTO) return { ok: false, error: "El archivo pesa más de 25 MB." };
  return { ok: true, datos: { adjunto_ruta: ruta, adjunto_tipo: formato.tipo, adjunto_nombre: String(adjunto.nombre ?? "archivo").replace(/[\u0000-\u001f]/g, "").slice(0, 120) || "archivo", adjunto_bytes: bytes } };
}

export type GifEnvio = { url: string; sticker: boolean };

export async function enviarMensaje(convId: string, texto: string, adjunto?: AdjuntoEnvio, gif?: GifEnvio, respuestaA?: string): Promise<Resultado> {
  const yo = await quienSoy();
  if (!yo || !UUID.test(convId)) return { ok: false, error: "No se ha podido enviar." };
  const limpio = String(texto ?? "").trim();
  if (!limpio && !adjunto && !gif) return { ok: false, error: "Escribe algo antes de enviar." };
  if (limpio.length > MAX_TEXTO) return { ok: false, error: `El mensaje es demasiado largo (máximo ${MAX_TEXTO} letras).` };

  const mia = await miParticipacion(convId, yo);
  if (!mia) return { ok: false, error: "No formas parte de esta conversación." };
  if (mia.silenciado) return { ok: false, error: "Ahora mismo no puedes escribir en este chat." };

  const admin = createAdminClient();
  const hace10s = new Date(Date.now() - 10_000).toISOString();
  const { count } = await admin.from("chat_mensajes").select("id", { count: "exact", head: true }).eq("autor_id", yo).gte("creado_en", hace10s);
  if ((count ?? 0) >= LIMITE_MENSAJES) return { ok: false, error: "Vas muy rápido. Espera unos segundos." };

  // Si lleva archivo: tiene que ser uno subido a ESTA conversación (la ruta empieza por su id) y existir de verdad.
  let datosAdjunto: DatosAdjunto | null = null;
  if (adjunto) {
    const v = await validarAdjunto(admin, convId, adjunto);
    if (!v.ok) return { ok: false, error: v.error };
    datosAdjunto = v.datos;
  }

  let datosGif: { adjunto_tipo: TipoAdjunto; gif_url: string } | null = null;
  if (gif) {
    const enlace = String(gif.url ?? "").split("?")[0];
    if (!ENLACE_GIPHY.test(enlace) || enlace.length > 400) return { ok: false, error: "No se ha podido enviar el GIF." };
    datosGif = { adjunto_tipo: gif.sticker ? "sticker" : "gif", gif_url: enlace };
  }

  // Si responde a otro mensaje, tiene que ser de ESTA conversación.
  let respuestaId: string | null = null;
  if (respuestaA && UUID.test(respuestaA)) {
    const { data: original } = await admin.from("chat_mensajes").select("id").eq("id", respuestaA).eq("conversacion_id", convId).is("borrado_en", null).maybeSingle();
    respuestaId = (original?.id as string | undefined) ?? null;
  }

  const ahora = new Date().toISOString();
  const { error } = await admin.from("chat_mensajes").insert({ conversacion_id: convId, autor_id: yo, texto: limpio, ...datosAdjunto, ...datosGif, ...(respuestaId ? { respuesta_a: respuestaId } : {}) });
  if (error) return { ok: false, error: "No se ha podido enviar." };
  await Promise.all([
    admin.from("chat_conversaciones").update({ ultimo_mensaje_en: ahora }).eq("id", convId),
    admin.from("chat_participantes").update({ leido_hasta: ahora }).eq("conversacion_id", convId).eq("user_id", yo),
  ]);
  return { ok: true };
}

// Busca GIFs o stickers en Giphy (sin texto = los del momento). La clave vive solo en el servidor.
export async function buscarGifs(consulta: string, sticker: boolean, pagina: number): Promise<{ ok: boolean; error?: string; resultados: ResultadoGif[] }> {
  const yo = await quienSoy();
  if (!yo) return { ok: false, error: "Inicia sesión.", resultados: [] };
  const clave = process.env.GIPHY_API_KEY;
  if (!clave) return { ok: false, error: "Los GIFs todavía no están activados.", resultados: [] };

  const q = String(consulta ?? "").trim().slice(0, 50);
  const offset = Math.min(Math.max(Math.floor(Number(pagina) || 0), 0), 20) * 24;
  const parametros = new URLSearchParams({ api_key: clave, limit: "24", offset: String(offset), rating: "g" });
  if (q) {
    parametros.set("q", q);
    parametros.set("lang", "es");
  }
  const url = `https://api.giphy.com/v1/${sticker ? "stickers" : "gifs"}/${q ? "search" : "trending"}?${parametros}`;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(6000), cache: "no-store" });
    if (!r.ok) return { ok: false, error: "No se han podido cargar los GIFs.", resultados: [] };
    const json = (await r.json()) as { data?: { id: string; images?: Record<string, { url?: string; width?: string; height?: string } | undefined> }[] };
    const resultados: ResultadoGif[] = [];
    for (const g of json.data ?? []) {
      const pequena = (sticker ? g.images?.fixed_width : (g.images?.fixed_width_downsampled ?? g.images?.fixed_width)) ?? g.images?.fixed_width_small;
      const grande = (sticker ? g.images?.fixed_width : (g.images?.downsized_medium ?? g.images?.fixed_width)) ?? pequena;
      if (!pequena?.url || !grande?.url) continue;
      resultados.push({ id: g.id, vista: pequena.url, url: grande.url, ancho: Number(pequena.width) || 100, alto: Number(pequena.height) || 100 });
    }
    return { ok: true, resultados };
  } catch {
    return { ok: false, error: "No se han podido cargar los GIFs.", resultados: [] };
  }
}

// ---- Solo el entrenador ------------------------------------------------------------------------------------------

// Personas a las que se puede escribir (para elegir en «Nueva conversación»): cualquiera con cuenta, menos una misma.
export async function alumnosParaChat(): Promise<AlumnoOpcion[]> {
  const { user } = await requireAdmin();
  const { data } = await createAdminClient().from("profiles").select("id, nombre, apellidos, email").neq("id", user.id).order("nombre", { ascending: true, nullsFirst: false }).limit(2000);
  return (data ?? [])
    .map((p) => ({ id: p.id as string, nombre: nombreDe(p), correo: (p.email as string | null) ?? "" }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

// Solo se aceptan ids de personas que existen (lo que llega del navegador no se da por bueno).
async function alumnosValidos(ids: string[]): Promise<string[]> {
  const limpios = [...new Set(ids.filter((i) => UUID.test(i)))];
  if (limpios.length === 0) return [];
  const { data } = await createAdminClient().from("profiles").select("id").in("id", limpios);
  return (data ?? []).map((p) => p.id as string);
}

export async function abrirPrivado(alumnoId: string): Promise<Resultado> {
  const { user } = await requireAdmin();
  const [valido] = await alumnosValidos([alumnoId]);
  if (!valido) return { ok: false, error: "No se ha encontrado a esa persona." };
  const admin = createAdminClient();

  if (valido === user.id) return { ok: false, error: "No puedes escribirte a ti misma." };

  // Si ya hay un chat entre las dos (lo haya empezado quien lo haya empezado), se abre ese.
  const { data: existentes } = await admin
    .from("chat_conversaciones")
    .select("id")
    .eq("tipo", "privada")
    .or(`and(entrenador_id.eq.${user.id},alumno_id.eq.${valido}),and(entrenador_id.eq.${valido},alumno_id.eq.${user.id})`)
    .order("ultimo_mensaje_en", { ascending: false })
    .limit(1);
  const existente = existentes?.[0];
  if (existente) {
    // Se asegura de que esté en la conversación (por si faltara).
    await admin.from("chat_participantes").upsert([{ conversacion_id: existente.id, user_id: user.id }], { onConflict: "conversacion_id,user_id", ignoreDuplicates: true });
    return { ok: true, id: existente.id as string };
  }

  const { data: nueva, error } = await admin.from("chat_conversaciones").insert({ entrenador_id: user.id, tipo: "privada", alumno_id: valido, creada_por: user.id }).select("id").maybeSingle();
  if (error || !nueva) return { ok: false, error: "No se ha podido crear la conversación." };
  await admin.from("chat_participantes").insert([
    { conversacion_id: nueva.id, user_id: user.id },
    { conversacion_id: nueva.id, user_id: valido },
  ]);
  return { ok: true, id: nueva.id as string };
}

export async function crearGrupo(nombre: string, alumnoIds: string[]): Promise<Resultado> {
  const { user } = await requireAdmin();
  const limpio = String(nombre ?? "").trim();
  if (limpio.length < 1 || limpio.length > 80) return { ok: false, error: "Ponle un nombre al grupo (hasta 80 letras)." };
  const validos = await alumnosValidos(Array.isArray(alumnoIds) ? alumnoIds.slice(0, 200) : []);
  if (validos.length === 0) return { ok: false, error: "Elige al menos una persona." };

  const admin = createAdminClient();
  const { data: nueva, error } = await admin.from("chat_conversaciones").insert({ entrenador_id: user.id, tipo: "grupo", nombre: limpio, creada_por: user.id }).select("id").maybeSingle();
  if (error || !nueva) return { ok: false, error: "No se ha podido crear el grupo." };
  await admin.from("chat_participantes").insert([user.id, ...validos].map((id) => ({ conversacion_id: nueva.id, user_id: id })));
  return { ok: true, id: nueva.id as string };
}

// Comprueba que la conversación es de este entrenador (y es un grupo, si se pide).
async function esMiConversacion(convId: string, entrenadorId: string, soloGrupo: boolean) {
  if (!UUID.test(convId)) return false;
  const { data } = await createAdminClient().from("chat_conversaciones").select("tipo").eq("id", convId).eq("entrenador_id", entrenadorId).maybeSingle();
  return !!data && (!soloGrupo || data.tipo === "grupo");
}

export async function silenciar(convId: string, userId: string, silenciado: boolean): Promise<Resultado> {
  const { user } = await requireAdmin();
  if (!UUID.test(userId) || userId === user.id || !(await esMiConversacion(convId, user.id, true))) return { ok: false, error: "No se ha podido cambiar." };
  const { error } = await createAdminClient().from("chat_participantes").update({ silenciado: !!silenciado }).eq("conversacion_id", convId).eq("user_id", userId);
  return { ok: !error, error: error ? "No se ha podido cambiar." : undefined };
}

// ---- Mensajes programados ----
const MIN_PROGRAMAR_MS = 30_000;
const MAX_PROGRAMAR_MS = 366 * 86_400_000;

export async function programarMensaje(convId: string, texto: string, enviarEn: string, adjunto?: AdjuntoEnvio): Promise<Resultado> {
  const yo = await quienSoy();
  if (!yo || !UUID.test(convId)) return { ok: false, error: "No se ha podido programar." };
  const limpio = String(texto ?? "").trim();
  if (!limpio && !adjunto) return { ok: false, error: "Escribe el mensaje antes de programarlo." };
  if (limpio.length > MAX_TEXTO) return { ok: false, error: `El mensaje es demasiado largo (máximo ${MAX_TEXTO} letras).` };
  const cuando = Date.parse(String(enviarEn ?? ""));
  if (!Number.isFinite(cuando)) return { ok: false, error: "Elige el día y la hora." };
  if (cuando < Date.now() + MIN_PROGRAMAR_MS) return { ok: false, error: "Elige una hora que todavía no haya pasado." };
  if (cuando > Date.now() + MAX_PROGRAMAR_MS) return { ok: false, error: "Solo se puede programar hasta dentro de un año." };

  const mia = await miParticipacion(convId, yo);
  if (!mia) return { ok: false, error: "No formas parte de esta conversación." };
  if (mia.silenciado) return { ok: false, error: "Ahora mismo no puedes escribir en este chat." };

  const admin = createAdminClient();
  const { count } = await admin.from("chat_programados").select("id", { count: "exact", head: true }).eq("autor_id", yo).eq("estado", "pendiente");
  if ((count ?? 0) >= 50) return { ok: false, error: "Ya tienes 50 mensajes programados. Cancela alguno." };
  let datos: DatosAdjunto | null = null;
  if (adjunto) {
    const v = await validarAdjunto(admin, convId, adjunto);
    if (!v.ok) return { ok: false, error: v.error };
    datos = v.datos;
  }
  const { error } = await admin.from("chat_programados").insert({ conversacion_id: convId, autor_id: yo, texto: limpio, enviar_en: new Date(cuando).toISOString(), ...(datos ?? {}) });
  return { ok: !error, error: error ? "No se ha podido programar. Falta ejecutar el archivo 116 en la base de datos." : undefined };
}

export async function obtenerProgramados(convId: string): Promise<Programado[]> {
  const yo = await quienSoy();
  if (!yo || !UUID.test(convId)) return [];
  const admin = createAdminClient();
  const pedir = (columnas: string) => admin.from("chat_programados").select(columnas).eq("conversacion_id", convId).eq("autor_id", yo).eq("estado", "pendiente").order("enviar_en", { ascending: true });
  let { data } = await pedir("id, texto, enviar_en, adjunto_nombre");
  if (!data) ({ data } = await pedir("id, texto, enviar_en")); // por si falta la columna del archivo
  return ((data ?? []) as unknown as { id: string; texto: string; enviar_en: string; adjunto_nombre?: string | null }[]).map((p) => ({ id: p.id, texto: p.texto, enviarEn: p.enviar_en, adjunto: p.adjunto_nombre ?? undefined }));
}

export async function cancelarProgramado(id: string): Promise<Resultado> {
  const yo = await quienSoy();
  if (!yo || !UUID.test(id)) return { ok: false, error: "No se ha podido cancelar." };
  const { error } = await createAdminClient().from("chat_programados").update({ estado: "cancelado" }).eq("id", id).eq("autor_id", yo).eq("estado", "pendiente");
  return { ok: !error, error: error ? "No se ha podido cancelar." : undefined };
}

// Cambia el texto de un mensaje propio (se marca como «editado»).
export async function editarMensaje(convId: string, mensajeId: string, texto: string): Promise<Resultado> {
  const yo = await quienSoy();
  if (!yo || !UUID.test(convId) || !UUID.test(mensajeId)) return { ok: false, error: "No se ha podido editar." };
  const limpio = String(texto ?? "").trim();
  if (limpio.length > MAX_TEXTO) return { ok: false, error: `El mensaje es demasiado largo (máximo ${MAX_TEXTO} letras).` };
  const mia = await miParticipacion(convId, yo);
  if (!mia || mia.silenciado) return { ok: false, error: "No se ha podido editar." };

  const admin = createAdminClient();
  const { data: m } = await admin.from("chat_mensajes").select("id, autor_id, adjunto_ruta, gif_url").eq("id", mensajeId).eq("conversacion_id", convId).is("borrado_en", null).maybeSingle();
  if (!m || m.autor_id !== yo) return { ok: false, error: "Solo puedes editar tus propios mensajes." };
  if (m.gif_url) return { ok: false, error: "Un GIF no se puede editar." };
  if (!limpio && !m.adjunto_ruta) return { ok: false, error: "El mensaje no puede quedar vacío." };

  let { error } = await admin.from("chat_mensajes").update({ texto: limpio, editado_en: new Date().toISOString() }).eq("id", mensajeId);
  if (error) ({ error } = await admin.from("chat_mensajes").update({ texto: limpio }).eq("id", mensajeId)); // todavía falta la columna (archivo 115)
  return { ok: !error, error: error ? "No se ha podido editar." : undefined };
}

// Borra un mensaje. «Para mí»: solo desaparece para quien lo borra. «Para todos»: desaparece para todas;
// lo puede hacer quien lo escribió o la entrenadora dueña de la conversación.
export async function borrarMensaje(convId: string, mensajeId: string, paraTodos = false): Promise<Resultado> {
  const yo = await quienSoy();
  const fallo = { ok: false, error: "No se ha podido borrar." };
  if (!yo || !UUID.test(convId) || !UUID.test(mensajeId)) return fallo;
  if (!(await miParticipacion(convId, yo))) return fallo;

  const admin = createAdminClient();
  const { data: m } = await admin.from("chat_mensajes").select("id, autor_id").eq("id", mensajeId).eq("conversacion_id", convId).maybeSingle();
  if (!m) return fallo;

  if (paraTodos) {
    const { data: c } = await admin.from("chat_conversaciones").select("entrenador_id").eq("id", convId).maybeSingle();
    if (m.autor_id !== yo && c?.entrenador_id !== yo) return { ok: false, error: "Solo puedes eliminar para todos tus propios mensajes." };
    const { error } = await admin.from("chat_mensajes").update({ borrado_en: new Date().toISOString(), borrado_por: yo }).eq("id", mensajeId);
    return { ok: !error, error: error ? fallo.error : undefined };
  }

  const { error } = await admin.from("chat_mensajes_ocultos").upsert({ mensaje_id: mensajeId, user_id: yo }, { onConflict: "mensaje_id,user_id", ignoreDuplicates: true });
  return { ok: !error, error: error ? fallo.error : undefined };
}

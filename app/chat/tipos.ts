// Tipos compartidos del chat (pantallas y acciones).

export type ConversacionFila = {
  id: string;
  tipo: "privada" | "grupo";
  nombre: string; // grupo: su nombre; privada: el nombre de la otra persona
  ultimoTexto: string;
  ultimoEn: string;
  sinLeer: number;
  vistoEn?: string | null; // privadas: última vez que se vio a la otra persona
};

export type TipoAdjunto = "imagen" | "video" | "audio" | "archivo" | "gif" | "sticker";

export type ResultadoGif = { id: string; vista: string; url: string; ancho: number; alto: number };

export type Adjunto = { tipo: TipoAdjunto; nombre: string; bytes: number; url: string };

export type MensajeFila = {
  id: string;
  autorId: string | null;
  autor: string;
  texto: string;
  creadoEn: string;
  mio: boolean;
  editado?: boolean; // se cambió el texto después de enviarlo
  estado?: "enviado" | "entregado" | "leido"; // solo en los mensajes propios: ✓ enviado, ✓✓ entregado, ✓✓ azul leído
  adjunto?: Adjunto;
  respuesta?: { id: string; autor: string; texto: string; mio: boolean; borrado: boolean }; // el mensaje al que responde
};

export type MiembroFila = { id: string; nombre: string; silenciado: boolean };

export type DetalleConversacion = {
  id: string;
  tipo: "privada" | "grupo";
  nombre: string;
  yoId: string; // la persona que está mirando
  esEntrenador: boolean; // quien mira es el entrenador dueño (puede silenciar y borrar)
  puedeEscribir: boolean;
  vistoEn?: string | null;
  mensajes: MensajeFila[];
  miembros: MiembroFila[];
  otro?: { id: string; nombre: string; correo: string }; // en privadas: la otra persona
};

export type Programado = { id: string; texto: string; enviarEn: string; adjunto?: string };

export type AlumnoOpcion = { id: string; nombre: string; correo?: string };

export type Resultado = { ok: boolean; error?: string; id?: string };

export const MAX_TEXTO = 2000;
export const MAX_ADJUNTO = 25 * 1024 * 1024; // 25 MB

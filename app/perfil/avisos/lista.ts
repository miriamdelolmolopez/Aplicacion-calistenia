// Cada aviso con su canal de correo (columna de profiles) y de app (clave dentro de avisos_app).
export type Aviso = { correo?: string; app?: string; es: string; en: string; fijo?: boolean };
export const ALUMNO: Aviso[] = [
  { correo: "avisos_reserva", app: "reserva", es: "Reserva confirmada", en: "Booking confirmed" },
  { correo: "avisos_cancelacion", app: "cancelacion", es: "Reserva cancelada", en: "Booking cancelled" },
  { correo: "avisos_recordatorio", app: "recordatorio", es: "Recordatorio de clase", en: "Class reminder" },
  { es: "Plaza liberada (lista de espera)", en: "Spot freed (waiting list)", fijo: true },
  { app: "entreno_dia", es: "Hoy toca entrenar", en: "Training day" },
  { correo: "avisos_bono", app: "bono", es: "Tu bono va a caducar", en: "Pass about to expire" },
  { correo: "avisos_bono_clases", app: "bono_clases", es: "Se te acaban las clases", en: "Running out of classes" },
];
export const ADMIN: Aviso[] = [
  { correo: "admin_avisa_reserva", app: "admin_reserva", es: "Alguien reserva", en: "Someone books" },
  { correo: "admin_avisa_cancelacion", app: "admin_cancelacion", es: "Alguien cancela", en: "Someone cancels" },
  { correo: "admin_avisa_minimo", app: "admin_minimo", es: "Clase sin el mínimo", en: "Class below minimum" },
  { correo: "admin_avisa_caducan", app: "admin_caducan", es: "Bonos a punto de caducar", en: "Passes about to expire" },
  { correo: "admin_avisa_regalos", app: "admin_regalos", es: "Cumpleaños de alumnos/as", en: "Students’ birthdays" },
  { correo: "admin_avisa_borrado", app: "admin_borrado", es: "Alguien pide borrar su cuenta", en: "Someone asks to delete their account" },
];

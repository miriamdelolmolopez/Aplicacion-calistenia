// Las que vienen de serie: su disparador no cambia; se pueden apagar y cambiar sus textos.
export const FIJAS: Record<string, { nombre: string; descripcion: string; disparador: string; dias?: string; cadaVez: boolean }> = {
  prueba_recordatorio: { nombre: "Recordatorio de la prueba", descripcion: "Avisa antes de la clase de prueba.", disparador: "Se acerca su clase de prueba", dias: "Días antes", cadaVez: true },
  prueba_despues: { nombre: "Después de la prueba", descripcion: "Escribe tras la clase de prueba.", disparador: "Ha hecho su clase de prueba", dias: "Días después", cadaVez: false },
  bono_caduca: { nombre: "Tarifa a punto de caducar", descripcion: "Avisa de que su tarifa se acaba.", disparador: "Su tarifa caduca pronto", dias: "Días antes", cadaVez: true },
  cumple: { nombre: "Cumpleaños", descripcion: "Felicita y hace el regalo de cumpleaños.", disparador: "Es su cumpleaños", cadaVez: true },
};

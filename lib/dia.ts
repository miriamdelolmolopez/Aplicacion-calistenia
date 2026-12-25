// Fechas siempre en hora de Madrid.
const Z = "Europe/Madrid";
const f = (o: Intl.DateTimeFormatOptions, en?: boolean) => new Intl.DateTimeFormat(en ? "en-GB" : "es-ES", { timeZone: Z, ...o });
export const hoy = () => new Intl.DateTimeFormat("en-CA", { timeZone: Z }).format(new Date());
export const clave = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: Z }).format(new Date(iso));
export const hora = (iso: string) => f({ hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
export const fecha = (iso: string | null | undefined, en?: boolean) => (iso ? f({ day: "numeric", month: "short" }, en).format(new Date(iso)) : "—");
export const diaLargo = (iso: string, en?: boolean) => f({ weekday: "short", day: "numeric", month: "short" }, en).format(new Date(iso));
export const mas = (dia: string, n: number) => new Date(Date.parse(dia + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
export const lunes = (dia: string) => mas(dia, -((new Date(dia + "T12:00:00Z").getUTCDay() + 6) % 7));
export const euro = (c: number) => (c / 100).toLocaleString("es-ES", { maximumFractionDigits: 2 }) + " €";

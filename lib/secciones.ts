// En qué sección del menú está lo que anuncia un aviso, para ponerle el número rojo.
const SECCIONES = ["/admin/inicio", "/admin/leads", "/admin/clientes", "/admin/reservas", "/admin/entreno", "/admin/tarifas", "/admin/pagos", "/admin/informes", "/admin/equipo", "/admin/automatizaciones", "/inicio", "/clases", "/rutina", "/perfil"];

export function seccionDe(tipo: string, enlace: string | null): string | null {
  if (tipo === "admin_pago" || tipo === "admin_cuota") return "/admin/pagos";
  if (tipo === "admin_borrado") return null; // va en la foto de perfil, hasta que se atiende
  const ruta = (enlace ?? "").split("?")[0];
  if (ruta.startsWith("/entreno")) return "/rutina";
  if (ruta.startsWith("/datos")) return "/perfil";
  return SECCIONES.find((s) => ruta === s || ruta.startsWith(s + "/")) ?? null;
}

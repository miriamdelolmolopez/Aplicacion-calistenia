// Pestañas de la sección Reservas (los tipos de servicio están en Tarifas).
export const TABS_RESERVAS: [string, string, string][] = [
  ["reservas", "Reservas", "/admin/reservas"],
  ["historial", "Historial", "/admin/reservas?v=historial"],
  ["horarios", "Horarios", "/admin/reservas?v=horarios"],
  ["plantillas", "Plantillas", "/admin/reservas?v=plantillas"],
  ["fijos", "Clientes fijos", "/admin/reservas?v=fijos"],
  ["tipos", "Tipos de reserva", "/admin/reservas/tipos"],
];

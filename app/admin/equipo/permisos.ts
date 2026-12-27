// Secciones sobre las que se puede dar permisos y niveles posibles (igual que en la versión anterior).
export const SECCIONES = ["Leads", "Clientes", "Reservas", "Entrenamiento", "Tarifas", "Pagos", "Informes", "Equipo", "Automatizaciones"];

export const NIVELES = [
  { valor: "no", texto: "Sin acceso" },
  { valor: "ver", texto: "Solo ver" },
  { valor: "editar", texto: "Edición completa" },
] as const;

// Nivel de cada sección y, en «_clientes», si ve a todos los clientes o solo a los que tiene asignados.
export type Permisos = Record<string, string>;
export type Rol = { id: string; nombre: string; descripcion?: string; permisos: Permisos };

const PESO: Record<string, number> = { no: 0, ver: 1, editar: 2 };

// Con varios roles, en cada sección vale el permiso más alto.
export function combinar(roles: unknown[]): Permisos {
  const limpios = roles.map(limpiarPermisos);
  return { ...Object.fromEntries(SECCIONES.map((s) => [s, limpios.reduce((a, p) => (PESO[p[s]] > PESO[a] ? p[s] : a), "no")])), _clientes: limpios.length && limpios.every((p) => p._clientes === "asignados") ? "asignados" : "todos" };
}

// El rol «Administrador» de serie se reconoce por esta marca guardada con sus permisos.
export const esFijo = (permisos: unknown) => !!(permisos as { _fijo?: unknown } | null)?._fijo;

export function limpiarPermisos(x: unknown): Permisos {
  const d = { ...((x && typeof x === "object" ? x : {}) as Record<string, unknown>) };
  // Pagos antes iba dentro de Clientes: quien no lo tenga apuntado sigue igual.
  d.Pagos ??= d.Clientes;
  return { ...Object.fromEntries(SECCIONES.map((s) => [s, d[s] === "ver" || d[s] === "editar" ? (d[s] as string) : "no"])), _clientes: d._clientes === "asignados" ? "asignados" : "todos", ...(colorDe(d) ? { _color: colorDe(d) } : {}) };
}

// El color de cada rol se guarda junto a sus permisos.
export function colorDe(permisos: unknown): string {
  const c = (permisos as { _color?: unknown } | null)?._color;
  return typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c) ? c : "";
}
export const estiloRol = (color: string) => (color ? { background: color + "26", color: `color-mix(in srgb, ${color} 60%, #000)` } : undefined);

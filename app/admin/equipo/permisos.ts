export const SECCIONES = ["Clientes", "Entrenamiento", "Nutrición", "Reservas", "Seguimiento", "Chats", "Tarifas", "Mis Pagos", "Informes", "Equipo"];

export const NIVELES = [
  { valor: "no", texto: "Sin acceso" },
  { valor: "ver", texto: "Solo ver" },
  { valor: "editar", texto: "Edición completa" },
] as const;

// Nivel de cada módulo y, en «_clientes», si solo ve los clientes que tiene asignados («asignados») o no («todos»).
export type Permisos = Record<string, string>;

export type Rol = { id: string; nombre: string; descripcion?: string; permisos: Permisos; color?: string; fijo?: boolean };

// El rol «Administrador» que viene de serie se reconoce por esta marca guardada con sus permisos.
export const esFijo = (permisos: unknown) => !!(permisos as { _fijo?: unknown } | null)?._fijo;
export type Miembro = { id: string; nombre: string; email: string; telefono: string; rol_id: string | null; accesos: Permisos | null; clientes: string[]; centros: string[]; activo?: boolean; todos_clientes?: boolean; da_clases?: boolean };

// Deja un permiso válido para cada módulo (lo que falte o venga mal, sin acceso).
export function limpiarPermisos(x: unknown): Permisos {
  const d = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  const ve = d._clientes === "asignados" ? "asignados" : "todos";
  return { ...Object.fromEntries(SECCIONES.map((s) => [s, d[s] === "ver" || d[s] === "editar" ? (d[s] as string) : "no"])), _clientes: ve };
}

export function iguales(a: unknown, b: unknown): boolean {
  const x = limpiarPermisos(a);
  const y = limpiarPermisos(b);
  return [...SECCIONES, "_clientes"].every((k) => x[k] === y[k]);
}

export function modulosActivos(p: unknown): string[] {
  const limpios = limpiarPermisos(p);
  return SECCIONES.filter((s) => limpios[s] !== "no");
}

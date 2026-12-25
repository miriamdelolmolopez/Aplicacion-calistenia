export type Tipo = Record<string, unknown> & { id: string; nombre: string; activo: boolean; servicio: string; disciplina_id?: string | null; duracion_min?: number };

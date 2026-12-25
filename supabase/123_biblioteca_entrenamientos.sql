-- Entrenamientos y secciones sueltos para reutilizar dentro de tus programas.
-- Pegar entero en Supabase > SQL Editor y pulsar Run. No borra nada: lo que ya hay sigue siendo «programa».
alter table public.rutinas add column if not exists clase text not null default 'programa'
  check (clase in ('programa', 'entrenamiento', 'seccion'));

notify pgrst, 'reload schema';

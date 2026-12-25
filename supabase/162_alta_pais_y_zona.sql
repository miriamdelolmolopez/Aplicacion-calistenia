-- 162: país y zona horaria de cada persona (se piden en el alta). Solo añade columnas.
alter table public.profiles add column if not exists pais text check (pais is null or pais ~ '^[A-Z]{2}$');
alter table public.profiles add column if not exists zona_horaria text;
notify pgrst, 'reload schema';

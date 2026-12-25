-- Provincia y población de cada persona.
alter table public.profiles add column if not exists provincia text;
alter table public.profiles add column if not exists ciudad text;
notify pgrst, 'reload schema';

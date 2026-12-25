-- 158 · Enlace de videollamada en cada reserva.
alter table public.reservas add column if not exists enlace_video text;
notify pgrst, 'reload schema';

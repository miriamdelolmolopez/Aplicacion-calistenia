-- 172 · Ver quién está apuntado a cada clase: cada persona puede pedir no mostrarse.
-- Pegar entero en Supabase > SQL Editor y pulsar Run. No borra nada.
alter table public.profiles add column if not exists ocultar_en_clases boolean not null default false;
notify pgrst, 'reload schema';

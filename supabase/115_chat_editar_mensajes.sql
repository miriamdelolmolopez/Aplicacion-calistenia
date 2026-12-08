-- Chat: poder editar un mensaje propio (se marca como «editado»).
-- Es seguro volver a ejecutarlo.

alter table public.chat_mensajes
  add column if not exists editado_en timestamptz;

notify pgrst, 'reload schema';

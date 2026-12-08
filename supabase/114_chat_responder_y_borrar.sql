-- Chat: responder a un mensaje y borrar mensajes «solo para mí».
-- Es seguro volver a ejecutarlo.

-- 1. Un mensaje puede responder a otro (si el original se borra del todo, la respuesta se queda sin cita) ------
alter table public.chat_mensajes
  add column if not exists respuesta_a uuid references public.chat_mensajes (id) on delete set null;

-- 2. Mensajes que cada persona ha ocultado solo para ella --------------------------------------------------
create table if not exists public.chat_mensajes_ocultos (
  mensaje_id uuid not null references public.chat_mensajes (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  creado_en timestamptz not null default now(),
  primary key (mensaje_id, user_id)
);
create index if not exists chat_ocultos_user_idx on public.chat_mensajes_ocultos (user_id);

-- Solo el servidor la lee y la escribe (igual que el resto del chat).
alter table public.chat_mensajes_ocultos enable row level security;
revoke all on public.chat_mensajes_ocultos from anon, authenticated;

notify pgrst, 'reload schema';

-- Chat: programar mensajes para que se envíen solos a una fecha y hora.
-- Es seguro volver a ejecutarlo.

-- 1. Los mensajes programados (solo el servidor los lee y los escribe, como el resto del chat) -----------------
create table if not exists public.chat_programados (
  id uuid primary key default gen_random_uuid(),
  conversacion_id uuid not null references public.chat_conversaciones (id) on delete cascade,
  autor_id uuid not null references public.profiles (id) on delete cascade,
  texto text not null check (char_length(texto) between 1 and 2000),
  enviar_en timestamptz not null,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'enviado', 'cancelado')),
  creado_en timestamptz not null default now(),
  enviado_en timestamptz
);
create index if not exists chat_prog_pendientes_idx on public.chat_programados (enviar_en) where estado = 'pendiente';
create index if not exists chat_prog_conv_idx on public.chat_programados (conversacion_id, autor_id);

alter table public.chat_programados enable row level security;
revoke all on public.chat_programados from anon, authenticated;

-- 2. Envía los que ya han llegado a su hora ------------------------------------------------------------------
create or replace function public.enviar_chat_programados()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer := 0;
  p record;
begin
  for p in
    update public.chat_programados
       set estado = 'enviado', enviado_en = now()
     where estado = 'pendiente' and enviar_en <= now()
    returning conversacion_id, autor_id, texto
  loop
    insert into public.chat_mensajes (conversacion_id, autor_id, texto) values (p.conversacion_id, p.autor_id, p.texto);
    update public.chat_conversaciones set ultimo_mensaje_en = now() where id = p.conversacion_id;
    update public.chat_participantes set leido_hasta = now() where conversacion_id = p.conversacion_id and user_id = p.autor_id;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function public.enviar_chat_programados() from public, anon, authenticated;
grant execute on function public.enviar_chat_programados() to service_role;

-- 3. Que se compruebe cada minuto (si no se puede activar aquí, la app los envía al abrir el chat) ----------------
do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'chat-programados';
  perform cron.schedule('chat-programados', '* * * * *', 'select public.enviar_chat_programados()');
exception when others then
  raise notice 'No se ha podido activar el envío automático cada minuto (%). Actívalo en Database > Extensions > pg_cron y vuelve a ejecutar este archivo.', sqlerrm;
end
$$;

notify pgrst, 'reload schema';

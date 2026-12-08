-- 111: Chat entre entrenadora y cliente (mensajes, adjuntos, GIF) y ultima conexion. No borra datos; se puede repetir.

-- ======== (de Kalia Coach: 120_chat.sql) ========
-- Chat (conversaciones privadas y de grupo). BORRADOR de Alberto, 2026-11-24. NO APLICADO en ningún Supabase.
-- Pégalo entero en el editor SQL de Supabase y pulsa Run. Se puede ejecutar más de una vez sin problema. No borra nada.
-- Necesita la tabla profiles (archivo 001) y la función es_admin().
-- Va numerado 120 para no chocar con los archivos de Miriam (llega hasta el 106).
--
-- Separación por entrenador desde el principio:
--  · Cada conversación pertenece a un entrenador (entrenador_id), como en Leads.
--  · Solo ven una conversación sus participantes (y el entrenador dueño).
--  · Las escrituras las hace el servidor (clave de servicio); las personas solo pueden LEER lo suyo.

-- 1. Conversaciones ----------------------------------------------------------------------------------------------
create table if not exists public.chat_conversaciones (
  id uuid primary key default gen_random_uuid(),
  entrenador_id uuid not null references public.profiles (id) on delete cascade,
  tipo text not null check (tipo in ('privada', 'grupo')),
  nombre text check (nombre is null or char_length(nombre) between 1 and 80), -- solo los grupos llevan nombre
  alumno_id uuid references public.profiles (id) on delete cascade,           -- solo las privadas: la otra persona
  creada_por uuid references public.profiles (id) on delete set null,
  ultimo_mensaje_en timestamptz not null default now(),
  creada_en timestamptz not null default now(),
  -- Una privada siempre lleva alumno y no nombre; un grupo siempre lleva nombre y no alumno.
  check ((tipo = 'privada' and alumno_id is not null and nombre is null)
      or (tipo = 'grupo' and alumno_id is null and nombre is not null))
);
-- Solo puede existir una conversación privada entre un entrenador y un alumno.
create unique index if not exists chat_privada_unica on public.chat_conversaciones (entrenador_id, alumno_id) where tipo = 'privada';
create index if not exists chat_conv_entrenador_idx on public.chat_conversaciones (entrenador_id, ultimo_mensaje_en desc);

-- 2. Participantes (quién está en cada conversación y hasta dónde ha leído) ---------------------------------------
create table if not exists public.chat_participantes (
  conversacion_id uuid not null references public.chat_conversaciones (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  leido_hasta timestamptz not null default now(),  -- los mensajes posteriores cuentan como «sin leer»
  silenciado boolean not null default false,       -- el entrenador puede silenciar a alguien en un grupo (no puede escribir)
  unido_en timestamptz not null default now(),
  primary key (conversacion_id, user_id)
);
create index if not exists chat_part_user_idx on public.chat_participantes (user_id);

-- 3. Mensajes ---------------------------------------------------------------------------------------------------
create table if not exists public.chat_mensajes (
  id uuid primary key default gen_random_uuid(),
  conversacion_id uuid not null references public.chat_conversaciones (id) on delete cascade,
  autor_id uuid references public.profiles (id) on delete set null,
  texto text not null check (char_length(texto) between 1 and 2000), -- primera versión: solo texto
  creado_en timestamptz not null default now(),
  borrado_en timestamptz,                                              -- el entrenador puede borrar mensajes (se oculta, no se pierde)
  borrado_por uuid references public.profiles (id) on delete set null
);
create index if not exists chat_msg_conv_idx on public.chat_mensajes (conversacion_id, creado_en desc);

-- 4. Funciones de ayuda para las reglas (evitan que una regla dependa de otra tabla con reglas) -------------------
create or replace function public.chat_es_participante(p_conv uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.chat_participantes where conversacion_id = p_conv and user_id = auth.uid());
$$;

create or replace function public.chat_es_entrenador_de(p_conv uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.chat_conversaciones where id = p_conv and entrenador_id = auth.uid());
$$;

-- 5. Seguridad: cada persona solo LEE lo suyo; todo lo que se escribe pasa por el servidor -------------------------
alter table public.chat_conversaciones enable row level security;
alter table public.chat_participantes enable row level security;
alter table public.chat_mensajes enable row level security;
revoke all on public.chat_conversaciones, public.chat_participantes, public.chat_mensajes from anon, authenticated;
grant select on public.chat_conversaciones, public.chat_participantes, public.chat_mensajes to authenticated;

drop policy if exists chat_conv_ver on public.chat_conversaciones;
create policy chat_conv_ver on public.chat_conversaciones
  for select to authenticated
  using (entrenador_id = (select auth.uid()) or (select public.chat_es_participante(id)));

drop policy if exists chat_part_ver on public.chat_participantes;
create policy chat_part_ver on public.chat_participantes
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.chat_es_participante(conversacion_id)) or (select public.chat_es_entrenador_de(conversacion_id)));

drop policy if exists chat_msg_ver on public.chat_mensajes;
create policy chat_msg_ver on public.chat_mensajes
  for select to authenticated
  using (borrado_en is null and ((select public.chat_es_participante(conversacion_id)) or (select public.chat_es_entrenador_de(conversacion_id))));

notify pgrst, 'reload schema';

-- ======== (de Kalia Coach: 121_chat_adjuntos.sql) ========
-- Chat · adjuntos: fotos, vídeos, audios y archivos en los mensajes.
-- Los archivos van a un almacén PRIVADO («chat»): nadie los abre directamente; el servidor da enlaces temporales
-- solo a quien está en la conversación. Es seguro volver a ejecutarlo.

-- 1. Columnas del adjunto en el mensaje (el texto puede ir vacío si hay adjunto) ---------------------------------
alter table public.chat_mensajes
  add column if not exists adjunto_ruta text,
  add column if not exists adjunto_tipo text,
  add column if not exists adjunto_nombre text,
  add column if not exists adjunto_bytes integer;

alter table public.chat_mensajes drop constraint if exists chat_mensajes_texto_check;
alter table public.chat_mensajes drop constraint if exists chat_msg_texto_o_adjunto;
alter table public.chat_mensajes add constraint chat_msg_texto_o_adjunto
  check (char_length(texto) <= 2000 and (char_length(texto) >= 1 or adjunto_ruta is not null));

alter table public.chat_mensajes drop constraint if exists chat_msg_adjunto_tipo;
alter table public.chat_mensajes add constraint chat_msg_adjunto_tipo
  check (adjunto_tipo is null or adjunto_tipo in ('imagen', 'video', 'audio', 'archivo'));

-- Un archivo solo puede colgar de un mensaje.
create unique index if not exists chat_msg_adjunto_unico on public.chat_mensajes (adjunto_ruta) where adjunto_ruta is not null;

-- 2. Almacén privado (hasta 25 MB por archivo, solo tipos permitidos). Sin reglas de lectura para las personas:
--    todo pasa por el servidor, que usa la clave de servicio. ------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'chat', 'chat', false, 26214400,
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'video/mp4', 'video/webm', 'video/quicktime',
    'audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/aac',
    'application/pdf', 'text/plain', 'text/csv', 'application/zip',
    'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ]
)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- ======== (de Kalia Coach: 122_chat_gifs.sql) ========
-- Chat · GIFs y stickers (de Giphy). Solo se guarda el enlace; no se sube nada al almacén.
-- Es seguro volver a ejecutarlo.

alter table public.chat_mensajes add column if not exists gif_url text;

alter table public.chat_mensajes drop constraint if exists chat_msg_adjunto_tipo;
alter table public.chat_mensajes add constraint chat_msg_adjunto_tipo
  check (adjunto_tipo is null or adjunto_tipo in ('imagen', 'video', 'audio', 'archivo', 'gif', 'sticker'));

alter table public.chat_mensajes drop constraint if exists chat_msg_texto_o_adjunto;
alter table public.chat_mensajes add constraint chat_msg_texto_o_adjunto
  check (char_length(texto) <= 2000 and (char_length(texto) >= 1 or adjunto_ruta is not null or gif_url is not null));

-- ======== (de Kalia Coach: 136_ultima_conexion.sql) ========
-- Chat: guardar cuándo se vio por última vez a cada persona, para mostrar «En línea» o «Última conexión hace…».
-- Pégalo entero en el editor SQL de Supabase y pulsa Run. Se puede ejecutar más de una vez sin problema. No borra nada.
-- Solo AÑADE una columna a los perfiles.

alter table public.profiles add column if not exists visto_en timestamptz;

notify pgrst, 'reload schema';

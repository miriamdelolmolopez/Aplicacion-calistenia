-- Rediseño de Clientes: notas privadas por persona, etiquetas de la lista y fecha de baja de los exalumnos.
-- Pégalo entero en el editor SQL de Supabase y pulsa Run. Se puede ejecutar más de una vez sin problema. No borra nada.

-- 1. Notas privadas: varias por persona, con título, texto y fecha. Solo las ve administración.
create table if not exists public.notas_cliente (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  titulo text not null default '' check (char_length(titulo) <= 80),
  texto text not null default '' check (char_length(texto) <= 4000),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index if not exists notas_cliente_user_idx on public.notas_cliente (user_id, actualizado_en desc);
alter table public.notas_cliente enable row level security;
revoke all on public.notas_cliente from anon, authenticated;

-- Copia la nota que ya existía (una sola vez por persona). La antigua se queda donde estaba.
insert into public.notas_cliente (user_id, titulo, texto, creado_en, actualizado_en)
select n.user_id, 'Nota general', left(n.texto, 4000), n.actualizado_en, n.actualizado_en
from public.notas_usuario n
where btrim(n.texto) <> ''
  and not exists (select 1 from public.notas_cliente c where c.user_id = n.user_id);

-- 2. Etiquetas de la lista de Clientes. Las de sistema (Alumno/a, Online…) llevan «clave»; las demás son propias.
create table if not exists public.clientes_etiquetas (
  id uuid primary key default gen_random_uuid(),
  columna text not null check (columna in ('tipo', 'servicios')),
  nombre text not null check (char_length(nombre) between 1 and 30),
  color text not null default 'gris' check (char_length(color) between 3 and 12),
  orden int not null default 0,
  clave text,
  unique (columna, nombre)
);
create unique index if not exists clientes_etiquetas_clave_idx on public.clientes_etiquetas (columna, clave) where clave is not null;

create table if not exists public.clientes_etiquetas_personas (
  etiqueta_id uuid not null references public.clientes_etiquetas (id) on delete cascade,
  persona_id uuid not null references public.profiles (id) on delete cascade,
  primary key (etiqueta_id, persona_id)
);
create index if not exists clientes_etiquetas_personas_persona_idx on public.clientes_etiquetas_personas (persona_id);

-- Seguridad: solo el servidor las lee y las escribe.
alter table public.clientes_etiquetas enable row level security;
alter table public.clientes_etiquetas_personas enable row level security;
revoke all on public.clientes_etiquetas, public.clientes_etiquetas_personas from anon, authenticated;

-- 3. Fecha de baja: el día en que una persona pasó a ser exalumno/a (para la gráfica «Bajas por mes»).
alter table public.profiles add column if not exists exalumno_desde timestamptz;

update public.profiles p
set exalumno_desde = coalesce(
  (select max(b.caduca_en) from public.bonos b where b.user_id = p.id and b.caduca_en <= now()),
  p.creado_en
)
where p.rol = 'exalumno' and p.exalumno_desde is null;

create or replace function public.marcar_baja_exalumno()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.rol = 'exalumno' and (tg_op = 'INSERT' or old.rol is distinct from 'exalumno') and new.exalumno_desde is null then
    new.exalumno_desde := now();
  elsif new.rol in ('alumno', 'invitado') and new.exalumno_desde is not null then
    new.exalumno_desde := null;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_marcar_baja on public.profiles;
create trigger profiles_marcar_baja
  before insert or update of rol on public.profiles
  for each row execute function public.marcar_baja_exalumno();

notify pgrst, 'reload schema';

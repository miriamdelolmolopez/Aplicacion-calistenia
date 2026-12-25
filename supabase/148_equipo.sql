-- Equipo (miembros, roles y permisos) y ubicaciones (centros). Sustituye a la tabla simple «ubicaciones» del 146.
create table if not exists public.equipo_roles (
  id uuid primary key default gen_random_uuid(),
  creado_por uuid not null references public.profiles (id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 60),
  descripcion text not null default '',
  permisos jsonb not null default '{}'::jsonb,
  color text not null default '',
  creado_en timestamptz not null default now()
);
create table if not exists public.equipo_miembros (
  id uuid primary key default gen_random_uuid(),
  creado_por uuid not null references public.profiles (id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 80),
  email text not null check (char_length(email) <= 160),
  telefono text not null default '' check (char_length(telefono) <= 30),
  rol_id uuid references public.equipo_roles (id) on delete set null,
  accesos jsonb,
  clientes uuid[] not null default '{}',
  activo boolean not null default true,
  todos_clientes boolean not null default false,
  creado_en timestamptz not null default now(),
  unique (creado_por, email)
);
create table if not exists public.centros (
  id uuid primary key default gen_random_uuid(),
  creado_por uuid not null references public.profiles (id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 80),
  tipo text not null default 'presencial',
  direccion text not null default '' check (char_length(direccion) <= 200),
  codigo_postal text not null default '',
  poblacion text not null default '',
  provincia text not null default '',
  pais text not null default '',
  telefono text not null default '' check (char_length(telefono) <= 30),
  email text not null default '',
  tipos_clase uuid[] not null default '{}',
  color text not null default '',
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);
create table if not exists public.centro_miembros (
  centro_id uuid not null references public.centros (id) on delete cascade,
  miembro_id uuid not null references public.equipo_miembros (id) on delete cascade,
  primary key (centro_id, miembro_id)
);
create table if not exists public.cliente_centros (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  todos boolean not null default false,
  centros uuid[] not null default '{}',
  entrenadores uuid[] not null default '{}'
);
alter table public.equipo_roles enable row level security;
alter table public.equipo_miembros enable row level security;
alter table public.centros enable row level security;
alter table public.centro_miembros enable row level security;
alter table public.cliente_centros enable row level security;
revoke all on public.equipo_roles, public.equipo_miembros, public.centros, public.centro_miembros, public.cliente_centros from anon, authenticated;
alter table public.profiles drop column if exists ubicacion_id;
drop table if exists public.ubicaciones;
notify pgrst, 'reload schema';

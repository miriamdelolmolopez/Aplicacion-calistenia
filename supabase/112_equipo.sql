-- 112: Equipo (miembros, roles y permisos) y centros/ubicaciones. No borra datos; se puede repetir.

-- ======== (de Kalia Coach: 140_equipo.sql) ========
-- Sección «Equipo»: roles con sus permisos y miembros del equipo.
-- Pégalo entero en el editor SQL de Supabase y pulsa Run. Se puede ejecutar más de una vez. No borra nada.
-- Solo guarda los datos: no crea cuentas ni da acceso a nadie.

create table if not exists public.equipo_roles (
  id uuid primary key default gen_random_uuid(),
  creado_por uuid not null references public.profiles (id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 60),
  permisos jsonb not null default '{}'::jsonb,
  creado_en timestamptz not null default now()
);

create table if not exists public.equipo_miembros (
  id uuid primary key default gen_random_uuid(),
  creado_por uuid not null references public.profiles (id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 80),
  email text not null check (char_length(email) <= 160),
  telefono text not null default '' check (char_length(telefono) <= 30),
  rol_id uuid references public.equipo_roles (id) on delete set null,
  accesos jsonb, -- vacío = los del rol
  clientes uuid[] not null default '{}',
  centros text not null default '' check (char_length(centros) <= 300),
  creado_en timestamptz not null default now(),
  unique (creado_por, email)
);

alter table public.equipo_roles enable row level security;
alter table public.equipo_miembros enable row level security;
revoke all on public.equipo_roles from anon, authenticated;
revoke all on public.equipo_miembros from anon, authenticated;

notify pgrst, 'reload schema';

-- ======== (de Kalia Coach: 141_centros.sql) ========
-- Centros, packs de centros, entrenadores de cada centro y centros de cada cliente.
-- Antes tiene que estar el archivo 140. Pégalo entero en el editor SQL de Supabase y pulsa Run.
-- Se puede ejecutar más de una vez. No borra nada.

create table if not exists public.centros (
  id uuid primary key default gen_random_uuid(),
  creado_por uuid not null references public.profiles (id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 80),
  direccion text not null default '' check (char_length(direccion) <= 200),
  telefono text not null default '' check (char_length(telefono) <= 30),
  tipos_clase uuid[] not null default '{}',
  creado_en timestamptz not null default now()
);

create table if not exists public.centro_miembros (
  centro_id uuid not null references public.centros (id) on delete cascade,
  miembro_id uuid not null references public.equipo_miembros (id) on delete cascade,
  primary key (centro_id, miembro_id)
);

create table if not exists public.centro_packs (
  id uuid primary key default gen_random_uuid(),
  creado_por uuid not null references public.profiles (id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 80),
  centros uuid[] not null default '{}',
  creado_en timestamptz not null default now()
);

create table if not exists public.cliente_centros (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  todos boolean not null default false,
  centros uuid[] not null default '{}',
  packs uuid[] not null default '{}'
);

alter table public.centros enable row level security;
alter table public.centro_miembros enable row level security;
alter table public.centro_packs enable row level security;
alter table public.cliente_centros enable row level security;
revoke all on public.centros from anon, authenticated;
revoke all on public.centro_miembros from anon, authenticated;
revoke all on public.centro_packs from anon, authenticated;
revoke all on public.cliente_centros from anon, authenticated;

notify pgrst, 'reload schema';

-- ======== (de Kalia Coach: 142_colores_equipo.sql) ========
-- Color de las etiquetas de roles y centros.
-- Antes tienen que estar los archivos 140 y 141. Pégalo entero en el editor SQL de Supabase y pulsa Run. No borra nada.

alter table public.equipo_roles add column if not exists color text not null default '';
alter table public.centros add column if not exists color text not null default '';

notify pgrst, 'reload schema';

-- ======== (de Kalia Coach: 143_centros_lugar.sql) ========
-- Provincia, población y país de cada centro.
alter table public.centros add column if not exists provincia text not null default '';
alter table public.centros add column if not exists poblacion text not null default '';
alter table public.centros add column if not exists pais text not null default '';
notify pgrst, 'reload schema';

-- ======== (de Kalia Coach: 144_equipo_completo.sql) ========
-- Estado de miembros y centros, descripción de los roles y entrenadores de cada cliente.
-- Antes tienen que estar los archivos 140 a 143. Pégalo entero en el editor SQL de Supabase y pulsa Run. No borra nada.
alter table public.equipo_miembros add column if not exists activo boolean not null default true;
alter table public.equipo_miembros add column if not exists todos_clientes boolean not null default false;
alter table public.equipo_roles add column if not exists descripcion text not null default '';
alter table public.centros add column if not exists activo boolean not null default true;
alter table public.centros add column if not exists tipo text not null default 'presencial';
alter table public.centros add column if not exists codigo_postal text not null default '';
alter table public.centros add column if not exists email text not null default '';
alter table public.cliente_centros add column if not exists entrenadores uuid[] not null default '{}';
notify pgrst, 'reload schema';

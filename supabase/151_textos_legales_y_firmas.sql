-- 151 · Textos legales propios (crear, nombrar, activar) y registro de quién los acepta y cuándo.
-- No borra nada.
create table if not exists public.documentos_legales (
  clave text primary key check (clave ~ '^[a-z0-9-]{2,60}$'),
  nombre text not null check (char_length(nombre) between 2 and 120),
  activo boolean not null default true,
  firmar boolean not null default true,
  orden int not null default 100,
  creado_en timestamptz not null default now()
);
insert into public.documentos_legales (clave, nombre, firmar, orden) values
  ('terminos', 'Términos y condiciones', true, 1),
  ('privacidad', 'Política de privacidad', true, 2),
  ('aviso-legal', 'Aviso legal', false, 3),
  ('cookies', 'Política de cookies', false, 4)
on conflict (clave) do nothing;

alter table public.textos_legales drop constraint if exists textos_legales_documento_check;

create table if not exists public.firmas_legales (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  documento text not null,
  nombre text not null,
  version text not null,
  contenido text not null,
  firmante text not null,
  firmado_en timestamptz not null default now(),
  unique (user_id, documento, version)
);

-- Los nombres de los textos son públicos (se ven al crear la cuenta); las firmas solo las lee CalisCoach.
alter table public.documentos_legales enable row level security;
revoke all on public.documentos_legales from anon, authenticated;
grant select on public.documentos_legales to anon, authenticated;
drop policy if exists documentos_legales_ver on public.documentos_legales;
create policy documentos_legales_ver on public.documentos_legales for select to anon, authenticated using (true);
alter table public.firmas_legales enable row level security;
revoke all on public.firmas_legales from anon, authenticated;

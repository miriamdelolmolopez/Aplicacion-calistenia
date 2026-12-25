-- Quién ha hecho cada cambio en la zona de administración. Solo se escribe y se lee: no se edita ni se borra.
create table if not exists public.registro_cambios (
  id bigint generated always as identity primary key,
  creado_en timestamptz not null default now(),
  autor_id uuid,
  autor text not null default '',
  accion text not null,
  cliente_id uuid,
  cliente text not null default '',
  detalle text not null default ''
);
create index if not exists registro_cambios_fecha on public.registro_cambios (creado_en desc);
create index if not exists registro_cambios_cliente on public.registro_cambios (cliente_id, creado_en desc);
alter table public.registro_cambios enable row level security;
revoke all on public.registro_cambios from anon, authenticated;
revoke update, delete, truncate on public.registro_cambios from service_role;
grant select, insert on public.registro_cambios to service_role;
notify pgrst, 'reload schema';

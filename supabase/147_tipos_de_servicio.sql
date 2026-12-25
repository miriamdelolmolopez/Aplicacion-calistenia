-- Tipos de servicio editables (grupales presenciales, 1-1, online...). Cada tipo de reserva pertenece a uno.
create table if not exists public.tipos_servicio (
  clave text primary key,
  nombre text not null check (char_length(nombre) between 2 and 80),
  orden int not null default 0,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);
alter table public.tipos_servicio enable row level security;
insert into public.tipos_servicio (clave, nombre, orden) values
  ('grupal_presencial', 'Entrenamientos grupales presenciales', 1),
  ('personal_presencial', 'Entrenamientos presenciales 1-1', 2),
  ('personal_online', 'Entrenamiento online 1-1', 3),
  ('grupal_online', 'Entrenamiento online grupal', 4)
on conflict (clave) do nothing;
alter table public.tipos_clase drop constraint if exists tipos_clase_servicio_tipo_check;
notify pgrst, 'reload schema';

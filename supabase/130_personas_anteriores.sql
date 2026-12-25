-- Al borrar a una persona se conservan sus pagos y sus reservas pasadas (con su nombre y correo anotados)
-- y se apunta su correo en un registro de «ya estuvo», con si hizo la clase de prueba.
-- Pegar entero en Supabase > SQL Editor y pulsar Run (después del 129). Se puede repetir.

alter table public.pagos add column if not exists persona_email text;

alter table public.reservas add column if not exists persona_nombre text;
alter table public.reservas add column if not exists persona_email text;
alter table public.reservas alter column user_id drop not null;
alter table public.reservas drop constraint if exists reservas_user_id_fkey;
alter table public.reservas
  add constraint reservas_user_id_fkey foreign key (user_id) references public.profiles (id) on delete set null;

create table if not exists public.personas_anteriores (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  nombre text,
  telefono text,
  alta_en timestamptz,
  baja_en timestamptz not null default now(),
  hizo_prueba boolean not null default false,
  prueba_en timestamptz
);
create unique index if not exists personas_anteriores_email on public.personas_anteriores (lower(email));
alter table public.personas_anteriores enable row level security; -- solo el servidor
revoke all on public.personas_anteriores from anon, authenticated;

create or replace function public.guardar_datos_pagos()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  nom text := nullif(trim(coalesce(old.nombre, '') || ' ' || coalesce(old.apellidos, '')), '');
  prueba timestamptz;
begin
  update public.pagos set persona_nombre = nom, persona_dni = old.dni, persona_email = old.email where user_id = old.id;
  update public.reservas set persona_nombre = nom, persona_email = old.email where user_id = old.id;
  select min(r.creado_en) into prueba from public.reservas r
   where r.user_id = old.id and (r.es_prueba or r.cupo = 'invitado') and r.estado in ('reservada', 'cancelada_tarde');
  if old.email is not null and old.rol not in ('admin', 'coach') then
    insert into public.personas_anteriores (email, nombre, telefono, alta_en, hizo_prueba, prueba_en)
    values (old.email, nom, old.telefono, old.creado_en, prueba is not null, prueba)
    on conflict (lower(email)) do update
      set nombre = coalesce(excluded.nombre, personas_anteriores.nombre), telefono = coalesce(excluded.telefono, personas_anteriores.telefono),
          baja_en = now(), hizo_prueba = personas_anteriores.hizo_prueba or excluded.hizo_prueba,
          prueba_en = coalesce(personas_anteriores.prueba_en, excluded.prueba_en);
  end if;
  return old;
end;
$$;

drop trigger if exists antes_de_borrar_perfil on public.profiles;
create trigger antes_de_borrar_perfil
  before delete on public.profiles
  for each row execute function public.guardar_datos_pagos();

notify pgrst, 'reload schema';

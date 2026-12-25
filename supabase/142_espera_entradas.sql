-- Anota quién ha entrado en una clase desde la lista de espera (para el informe de Reservas).
create table if not exists public.espera_entradas (
  sesion_id uuid not null,
  user_id uuid not null,
  entro_en timestamptz not null default now(),
  primary key (sesion_id, user_id)
);
alter table public.espera_entradas enable row level security;

create or replace function public.anotar_entrada_espera() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.reservas where sesion_id = old.sesion_id and user_id = old.user_id and estado = 'reservada') then
    insert into public.espera_entradas (sesion_id, user_id) values (old.sesion_id, old.user_id) on conflict do nothing;
  end if;
  return null;
end $$;

drop trigger if exists anota_entrada_espera on public.lista_espera;
create constraint trigger anota_entrada_espera after delete on public.lista_espera
  deferrable initially deferred for each row execute function public.anotar_entrada_espera();

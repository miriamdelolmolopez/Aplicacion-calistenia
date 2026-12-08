-- Visitas a las webs conectadas (para ver «visitas vs formularios enviados» en el Inicio). Es seguro volver a ejecutarlo.
-- Solo se cuenta cuántas veces se abre la página cada día; no se guarda nada de quien la visita.

create table if not exists public.leads_visitas (
  conexion_id uuid not null references public.leads_conexiones (id) on delete cascade,
  dia date not null,
  visitas integer not null default 0,
  primary key (conexion_id, dia)
);

alter table public.leads_visitas enable row level security;
revoke all on public.leads_visitas from anon, authenticated;

create or replace function public.registrar_visita_lead(p_conexion uuid)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.leads_visitas (conexion_id, dia, visitas)
  values (p_conexion, (now() at time zone 'Europe/Madrid')::date, 1)
  on conflict (conexion_id, dia) do update set visitas = public.leads_visitas.visitas + 1;
$$;
revoke all on function public.registrar_visita_lead(uuid) from public, anon, authenticated;
grant execute on function public.registrar_visita_lead(uuid) to service_role;

notify pgrst, 'reload schema';

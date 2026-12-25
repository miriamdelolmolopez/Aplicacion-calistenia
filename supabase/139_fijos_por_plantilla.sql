-- Los alumnos fijos pertenecen a cada plantilla de horario (se copian con ella). La tabla plazas_fijas pasa a ser lo que está en vigor.
create table if not exists public.plantilla_fijas (
  id uuid primary key default gen_random_uuid(),
  plantilla_id uuid not null references public.plantillas_horario (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  tipo_id uuid not null references public.tipos_clase (id) on delete cascade,
  dia_semana int not null check (dia_semana between 1 and 7),
  hora time not null,
  unique (plantilla_id, user_id, tipo_id, dia_semana, hora)
);
alter table public.plantilla_fijas enable row level security; -- solo el servidor
revoke all on public.plantilla_fijas from public, anon, authenticated;
grant all on public.plantilla_fijas to service_role;

-- Lo que había: pasa a la plantilla principal.
insert into public.plantilla_fijas (plantilla_id, user_id, tipo_id, dia_semana, hora)
select (select id from public.plantillas_horario order by principal desc, orden limit 1), user_id, tipo_id, dia_semana, hora
from public.plazas_fijas
where exists (select 1 from public.plantillas_horario)
on conflict do nothing;
notify pgrst, 'reload schema';

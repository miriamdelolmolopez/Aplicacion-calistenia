-- Qué plantilla se publicó y para qué fechas: la que cubre el día de hoy es la «actual».
create table if not exists public.publicaciones_horario (
  id uuid primary key default gen_random_uuid(),
  plantilla_id uuid not null references public.plantillas_horario (id) on delete cascade,
  desde date not null,
  hasta date not null,
  creado_en timestamptz not null default now()
);
alter table public.publicaciones_horario enable row level security; -- solo el servidor
revoke all on public.publicaciones_horario from public, anon, authenticated;
grant all on public.publicaciones_horario to service_role;
notify pgrst, 'reload schema';

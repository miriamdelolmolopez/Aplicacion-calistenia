-- Programas de entrenamiento: tipo (fijo o calendario) y etiquetas.
-- Pegar entero en Supabase > SQL Editor y pulsar Run. No borra nada: lo que ya hay queda como «Fijo» y sin etiquetas.
alter table public.rutinas add column if not exists tipo_programa text not null default 'fijo'
  check (tipo_programa in ('fijo', 'calendario'));
alter table public.rutinas add column if not exists etiquetas text[] not null default '{}'::text[];

notify pgrst, 'reload schema';

-- Candado de la biblioteca de ejercicios. Cerrado (como hasta ahora): cada alumno/a solo ve los ejercicios de sus rutinas.
-- Abierto: quien tiene un plan online en marcha ve toda la biblioteca (solo los ejercicios activos).
create or replace function public.biblioteca_abierta()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and coalesce((select a.valor from public.ajustes a where a.clave = 'biblioteca_alumnos'), 'false') = 'true'
    and public.tiene_plan_online(auth.uid());
$$;
revoke all on function public.biblioteca_abierta() from public, anon;
grant execute on function public.biblioteca_abierta() to authenticated, service_role;

drop policy if exists ejercicios_biblioteca_ver on public.ejercicios;
create policy ejercicios_biblioteca_ver on public.ejercicios
  for select to authenticated using (activo and (select public.biblioteca_abierta()));

drop policy if exists ejercicio_musculos_biblioteca_ver on public.ejercicio_musculos;
create policy ejercicio_musculos_biblioteca_ver on public.ejercicio_musculos
  for select to authenticated using ((select public.biblioteca_abierta()));

drop policy if exists ejercicio_materiales_biblioteca_ver on public.ejercicio_materiales;
create policy ejercicio_materiales_biblioteca_ver on public.ejercicio_materiales
  for select to authenticated using ((select public.biblioteca_abierta()));

drop policy if exists materiales_biblioteca_ver on public.materiales;
create policy materiales_biblioteca_ver on public.materiales
  for select to authenticated using ((select public.biblioteca_abierta()));

notify pgrst, 'reload schema';

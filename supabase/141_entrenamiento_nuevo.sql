-- Entrenamiento: dificultad en 4 niveles, etiquetas en las sesiones, alternativas en los ejercicios de una sesión.
-- No borra nada: lo que ya hay se conserva (fácil pasa a principiante y difícil a avanzado).
do $$
declare c text;
begin
  for c in select conname from pg_constraint where conrelid = 'public.ejercicios'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%dificultad%' loop
    execute format('alter table public.ejercicios drop constraint %I', c);
  end loop;
end $$;
update public.ejercicios set dificultad = 'principiante' where dificultad = 'facil';
update public.ejercicios set dificultad = 'avanzado' where dificultad = 'dificil';
alter table public.ejercicios add constraint ejercicios_dificultad_nueva check (dificultad is null or dificultad in ('iniciacion', 'principiante', 'intermedio', 'avanzado'));

alter table public.rutina_sesiones add column if not exists etiquetas text[] not null default '{}';
alter table public.rutina_items add column if not exists alternativas uuid[] not null default '{}';

-- Duplicar también copia el tipo (programa o sesión de la biblioteca), las etiquetas y las alternativas.
create or replace function public.duplicar_rutina(p_rutina uuid, p_user_destino uuid, p_nombre text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  s record;
  nueva uuid;
  nueva_sesion uuid;
begin
  select * into r from public.rutinas where id = p_rutina;
  if not found then
    raise exception 'Rutina no encontrada';
  end if;
  if p_user_destino is not null
     and not exists (select 1 from public.profiles where id = p_user_destino and rol = 'alumno') then
    raise exception 'La persona debe ser alumno';
  end if;

  insert into public.rutinas (user_id, nombre, nota, entrenos_semana, semanas, foto_url, estado, clase, etiquetas)
  values (
    p_user_destino,
    coalesce(nullif(trim(p_nombre), ''), r.nombre || ' (copia)'),
    r.nota, r.entrenos_semana, r.semanas, r.foto_url, 'borrador',
    case when p_user_destino is null then r.clase else 'programa' end,
    r.etiquetas
  )
  returning id into nueva;

  for s in select * from public.rutina_sesiones where rutina_id = p_rutina order by orden loop
    insert into public.rutina_sesiones (rutina_id, orden, nombre, nota, foto_url, secciones, etiquetas)
    values (nueva, s.orden, s.nombre, s.nota, s.foto_url, s.secciones, s.etiquetas)
    returning id into nueva_sesion;

    insert into public.rutina_items (
      sesion_id, ejercicio_id, orden, series, reps_min, reps_max, segundos_min, segundos_max,
      peso_kg, distancia_m, descanso_seg, nota, grupo, seccion, columnas, series_detalle, alternativas
    )
    select nueva_sesion, ejercicio_id, orden, series, reps_min, reps_max, segundos_min, segundos_max,
           peso_kg, distancia_m, descanso_seg, nota, grupo, seccion, columnas, series_detalle, alternativas
    from public.rutina_items where sesion_id = s.id;
  end loop;

  return nueva;
end;
$$;
revoke all on function public.duplicar_rutina(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.duplicar_rutina(uuid, uuid, text) to service_role;
notify pgrst, 'reload schema';

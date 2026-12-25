-- Editor nuevo de programas: secciones (Calentamiento…), columnas a elegir y una fila por cada serie.
-- Pegar entero en Supabase > SQL Editor y pulsar Run. No borra nada: las rutinas que ya hay se ven igual.
alter table public.rutina_sesiones add column if not exists secciones jsonb not null default '[]'::jsonb;
alter table public.rutina_items add column if not exists seccion uuid;
alter table public.rutina_items add column if not exists columnas text[];
alter table public.rutina_items add column if not exists series_detalle jsonb;

-- Guarda de una vez todo lo que se ve en el editor: o se guarda entero o no se guarda nada.
create or replace function public.guardar_programa(p_rutina uuid, p jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sesiones uuid[] := array(select (s->>'id')::uuid from jsonb_array_elements(p->'sesiones') s);
  v_items uuid[] := array(select (i->>'id')::uuid from jsonb_array_elements(p->'items') i);
begin
  if not exists (select 1 from public.rutinas where id = p_rutina) then
    raise exception 'Rutina no encontrada';
  end if;
  -- Nada de lo que llega puede ser de otra rutina.
  if exists (select 1 from public.rutina_sesiones where id = any (v_sesiones) and rutina_id <> p_rutina)
     or exists (select 1 from public.rutina_items i join public.rutina_sesiones s on s.id = i.sesion_id
                where i.id = any (v_items) and s.rutina_id <> p_rutina)
     or exists (select 1 from jsonb_array_elements(p->'items') i where not ((i->>'sesion_id')::uuid = any (v_sesiones))) then
    raise exception 'Datos no válidos';
  end if;

  update public.rutinas set nombre = p->>'nombre', nota = nullif(p->>'nota', ''), actualizado_en = now() where id = p_rutina;

  insert into public.rutina_sesiones (id, rutina_id, orden, nombre, nota, archivada, secciones)
  select x.id, p_rutina, x.orden, x.nombre, nullif(x.nota, ''), x.archivada, x.secciones
  from jsonb_to_recordset(p->'sesiones') as x(id uuid, orden int, nombre text, nota text, archivada boolean, secciones jsonb)
  on conflict (id) do update set orden = excluded.orden, nombre = excluded.nombre, nota = excluded.nota,
    archivada = excluded.archivada, secciones = excluded.secciones;

  insert into public.rutina_items (id, sesion_id, ejercicio_id, orden, series, reps_min, reps_max, segundos_min, segundos_max,
    peso_kg, distancia_m, descanso_seg, nota, grupo, seccion, columnas, series_detalle)
  select x.id, x.sesion_id, x.ejercicio_id, x.orden, x.series, x.reps_min, x.reps_max, x.segundos_min, x.segundos_max,
    x.peso_kg, x.distancia_m, x.descanso_seg, nullif(x.nota, ''), x.grupo, x.seccion,
    array(select jsonb_array_elements_text(x.columnas)), x.series_detalle
  from jsonb_to_recordset(p->'items') as x(id uuid, sesion_id uuid, ejercicio_id uuid, orden int, series int, reps_min int, reps_max int,
    segundos_min int, segundos_max int, peso_kg numeric, distancia_m int, descanso_seg int, nota text, grupo int, seccion uuid,
    columnas jsonb, series_detalle jsonb)
  on conflict (id) do update set sesion_id = excluded.sesion_id, ejercicio_id = excluded.ejercicio_id, orden = excluded.orden,
    series = excluded.series, reps_min = excluded.reps_min, reps_max = excluded.reps_max, segundos_min = excluded.segundos_min,
    segundos_max = excluded.segundos_max, peso_kg = excluded.peso_kg, distancia_m = excluded.distancia_m,
    descanso_seg = excluded.descanso_seg, nota = excluded.nota, grupo = excluded.grupo, seccion = excluded.seccion,
    columnas = excluded.columnas, series_detalle = excluded.series_detalle;

  delete from public.rutina_items i using public.rutina_sesiones s
  where i.sesion_id = s.id and s.rutina_id = p_rutina and not (i.id = any (v_items));
  delete from public.rutina_sesiones where rutina_id = p_rutina and not (id = any (v_sesiones));
end;
$$;
revoke all on function public.guardar_programa(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.guardar_programa(uuid, jsonb) to service_role;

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

  insert into public.rutinas (user_id, nombre, nota, entrenos_semana, semanas, foto_url, estado)
  values (
    p_user_destino,
    coalesce(nullif(trim(p_nombre), ''), r.nombre || ' (copia)'),
    r.nota,
    r.entrenos_semana,
    r.semanas,
    r.foto_url,
    'borrador'
  )
  returning id into nueva;

  for s in select * from public.rutina_sesiones where rutina_id = p_rutina order by orden loop
    insert into public.rutina_sesiones (rutina_id, orden, nombre, nota, foto_url, secciones)
    values (nueva, s.orden, s.nombre, s.nota, s.foto_url, s.secciones)
    returning id into nueva_sesion;

    insert into public.rutina_items (
      sesion_id, ejercicio_id, orden, series, reps_min, reps_max, segundos_min, segundos_max,
      peso_kg, distancia_m, descanso_seg, nota, grupo, seccion, columnas, series_detalle
    )
    select nueva_sesion, ejercicio_id, orden, series, reps_min, reps_max, segundos_min, segundos_max,
           peso_kg, distancia_m, descanso_seg, nota, grupo, seccion, columnas, series_detalle
    from public.rutina_items where sesion_id = s.id;
  end loop;

  return nueva;
end;
$$;

notify pgrst, 'reload schema';

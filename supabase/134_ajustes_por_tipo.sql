-- Cada tipo de reserva tiene sus propios ajustes (ya no hay ajustes generales ni de plantilla).
-- Las plazas fijas son las personas que apuntas a mano en las plantillas de horarios; el resto de plazas son flexibles.
-- Pegar entero en Supabase > SQL Editor y pulsar Run (después del 133). Se puede repetir. No borra datos.

alter table public.tipos_clase
  add column if not exists apertura_dia int,
  add column if not exists apertura_min int,
  add column if not exists cierre_min int;

-- Valor de un ajuste para una clase: el suyo; si no, el de su tipo de reserva; si no, el de por defecto.
create or replace function public.cfg_sesion(p_sesion uuid, p_col text, p_def int)
returns int language sql stable set search_path = public as $$
  select coalesce((
    select coalesce(
      (to_jsonb(s) ->> p_col)::int,
      (case p_col when 'plazas' then t.plazas_max::text
                  when 'espera_activa' then (t.lista_espera::int)::text
                  when 'espera_auto' then (t.espera_auto::int)::text
                  when 'minimo_personas' then t.minimo_alumnos::text
                  else to_jsonb(t) ->> p_col end)::int)
    from public.sesiones_clase s join public.tipos_clase t on t.id = s.tipo_id where s.id = p_sesion), p_def);
$$;

-- Cuántas personas tienen plaza fija en esa clase (las apuntadas en la plantilla de horarios).
create or replace function public.fijas_de(p_sesion uuid)
returns int language sql stable set search_path = public as $$
  select count(*)::int from public.plazas_fijas f join public.sesiones_clase s on s.id = p_sesion
  where f.tipo_id = s.tipo_id and f.dia_semana = extract(isodow from s.empieza_en at time zone 'Europe/Madrid')
    and f.hora = (s.empieza_en at time zone 'Europe/Madrid')::time;
$$;

create or replace function public.cupo_libre(p_sesion uuid, p_cupo text)
returns int language plpgsql stable security definer set search_path = public as $$
declare s record; total int; usadas int; liberadas int; tope int; nf int;
begin
  select * into s from public.sesiones_clase where id = p_sesion;
  select s.plazas - count(*) into total from public.reservas where sesion_id = p_sesion and estado = 'reservada';
  nf := public.fijas_de(p_sesion);
  if p_cupo = 'invitado' then
    select count(*) into usadas from public.reservas where sesion_id = p_sesion and estado = 'reservada' and (es_prueba or cupo = 'invitado');
    return least(total, s.plazas_prueba - usadas);
  end if;
  select count(*) into usadas from public.reservas where sesion_id = p_sesion and estado = 'reservada' and cupo = p_cupo;
  if p_cupo = 'fija' then
    tope := nf;
  else
    -- Las plazas fijas que alguien ha anulado ese día pasan a las flexibles.
    select count(*) into liberadas from public.reservas where sesion_id = p_sesion and estado in ('cancelada', 'cancelada_tarde') and cupo = 'fija';
    tope := s.plazas - nf + least(liberadas, nf);
  end if;
  return least(total, tope - usadas);
end; $$;


-- Al publicar, cada clase sale con las plazas de su tipo de reserva (o las de esa hora si se pusieron); el resto lo hereda del tipo.
create or replace function public.crear_clases_rango(p_plantilla uuid, p_desde date, p_hasta date, p_pasadas boolean default false)
returns int language plpgsql security definer set search_path = public as $$
declare
  creadas int := 0; nuevas int; dia date; fila record; inicio timestamptz;
begin
  for dia in select generate_series(p_desde, p_hasta, interval '1 day')::date loop
    for fila in
      select c.hora, c.coach_id, t.id as tipo_id, coalesce(c.plazas, t.plazas_max) as plazas, coalesce(c.plazas_prueba, t.plazas_prueba) as plazas_prueba
      from public.plantilla_clases c join public.tipos_clase t on t.id = c.tipo_id
      where c.plantilla_id = p_plantilla and t.activo and c.dia_semana = extract(isodow from dia)
    loop
      inicio := (dia + fila.hora) at time zone 'Europe/Madrid';
      if p_pasadas or inicio > now() then
        insert into public.sesiones_clase (tipo_id, empieza_en, plazas, plazas_prueba, coach_id)
        values (fila.tipo_id, inicio, fila.plazas, least(fila.plazas_prueba, fila.plazas), fila.coach_id)
        on conflict (tipo_id, empieza_en) do nothing;
        get diagnostics nuevas = row_count;
        creadas := creadas + nuevas;
      end if;
    end loop;
  end loop;
  return creadas;
end; $$;

revoke all on function public.fijas_de(uuid), public.cfg_sesion(uuid, text, int), public.cupo_libre(uuid, text), public.crear_clases_rango(uuid, date, date, boolean) from public, anon, authenticated;
grant execute on function public.fijas_de(uuid), public.cfg_sesion(uuid, text, int), public.cupo_libre(uuid, text), public.crear_clases_rango(uuid, date, date, boolean) to service_role;

notify pgrst, 'reload schema';

-- Al publicar un horario, cada clase sale con los ajustes de su hora, o de su plantilla, o los generales.
-- Pegar entero en Supabase > SQL Editor y pulsar Run (después del 132). Se puede repetir. No borra datos.

create or replace function public.crear_clases_rango(p_plantilla uuid, p_desde date, p_hasta date, p_pasadas boolean default false)
returns int language plpgsql security definer set search_path = public as $$
declare
  creadas int := 0; nuevas int; dia date; fila record; inicio timestamptz;
  g_plazas int := coalesce((select nullif(valor, '')::int from public.ajustes where clave = 'res_plazas'), 10);
  g_prueba int := coalesce((select nullif(valor, '')::int from public.ajustes where clave = 'res_plazas_prueba'), 2);
  g_fijas int := coalesce((select nullif(valor, '')::int from public.ajustes where clave = 'res_plazas_fijas_n'), 0);
begin
  for dia in select generate_series(p_desde, p_hasta, interval '1 day')::date loop
    for fila in
      select c.hora, c.coach_id, t.id as tipo_id,
        coalesce(c.plazas, ph.plazas, case when t.servicio = 'individual' then 1 else g_plazas end) as plazas,
        coalesce(c.plazas_prueba, ph.plazas_prueba, case when t.servicio = 'individual' then 0 else g_prueba end) as plazas_prueba,
        coalesce(c.plazas_fijas_n, ph.plazas_fijas_n, case when t.servicio = 'individual' then 0 else g_fijas end) as fijas,
        coalesce(c.reserva_dias_max, ph.reserva_dias_max) as reserva_dias_max, coalesce(c.apertura_dia, ph.apertura_dia) as apertura_dia, coalesce(c.apertura_min, ph.apertura_min) as apertura_min, coalesce(c.cierre_min, ph.cierre_min) as cierre_min, coalesce(c.cancelacion_horas, ph.cancelacion_horas) as cancelacion_horas, coalesce(c.espera_activa, ph.espera_activa) as espera_activa, coalesce(c.espera_auto, ph.espera_auto) as espera_auto, coalesce(c.espera_minutos, ph.espera_minutos) as espera_minutos, coalesce(c.espera_hasta_horas, ph.espera_hasta_horas) as espera_hasta_horas, coalesce(c.minimo_personas, ph.minimo_personas) as minimo_personas, coalesce(c.minimo_horas, ph.minimo_horas) as minimo_horas
      from public.plantilla_clases c
      join public.plantillas_horario ph on ph.id = c.plantilla_id
      join public.tipos_clase t on t.id = c.tipo_id
      where c.plantilla_id = p_plantilla and t.activo and c.dia_semana = extract(isodow from dia)
    loop
      inicio := (dia + fila.hora) at time zone 'Europe/Madrid';
      if p_pasadas or inicio > now() then
        insert into public.sesiones_clase (tipo_id, empieza_en, plazas, plazas_prueba, plazas_fijas_n, plazas_flex_n, coach_id, reserva_dias_max, apertura_dia, apertura_min, cierre_min, cancelacion_horas, espera_activa, espera_auto, espera_minutos, espera_hasta_horas, minimo_personas, minimo_horas)
        values (fila.tipo_id, inicio, fila.plazas, least(fila.plazas_prueba, fila.plazas), least(fila.fijas, fila.plazas), greatest(0, fila.plazas - fila.fijas), fila.coach_id, fila.reserva_dias_max, fila.apertura_dia, fila.apertura_min, fila.cierre_min, fila.cancelacion_horas, fila.espera_activa, fila.espera_auto, fila.espera_minutos, fila.espera_hasta_horas, fila.minimo_personas, fila.minimo_horas)
        on conflict (tipo_id, empieza_en) do nothing;
        get diagnostics nuevas = row_count;
        creadas := creadas + nuevas;
      end if;
    end loop;
  end loop;
  return creadas;
end; $$;

revoke all on function public.crear_clases_rango(uuid, date, date, boolean) from public, anon, authenticated;
grant execute on function public.crear_clases_rango(uuid, date, date, boolean) to service_role;

notify pgrst, 'reload schema';

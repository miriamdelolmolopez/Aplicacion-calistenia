-- Ubicación por clase, ajustes completos en las clases de las plantillas y apuntar a una clase ya empezada (solo la administradora).
alter table public.sesiones_clase add column if not exists ubicacion text;
alter table public.plantilla_clases add column if not exists ubicacion text;

create or replace function public.reservar_clase(p_user uuid, p_sesion uuid, p_admin uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  s record; t record; b record; perfil record;
  nombre_cupo text; pool text; ocupadas int; ocupadas_prueba int; nueva uuid; dias_max int; coste int := 1;
  horas_prioridad int := public.ajuste_numero('espera_prioridad_horas', 2);
begin
  select * into s from public.sesiones_clase where id = p_sesion for update;
  if not found then raise exception 'Clase no encontrada'; end if;
  if s.estado <> 'programada' then raise exception 'La clase está cancelada'; end if;
  if s.empieza_en <= now() and p_admin is null then raise exception 'La clase ya ha empezado'; end if;
  select * into t from public.tipos_clase where id = s.tipo_id;
  t.reserva_dias_max := public.cfg_sesion(s.id, 'reserva_dias_max', 14);
  t.cancelacion_horas := public.cfg_sesion(s.id, 'cancelacion_horas', 12);
  t.lista_espera := public.cfg_sesion(s.id, 'espera_activa', 1) = 1;
  t.espera_auto := public.cfg_sesion(s.id, 'espera_auto', 0) = 1;
  t.espera_minutos := public.cfg_sesion(s.id, 'espera_minutos', 30);
  t.espera_hasta_horas := public.cfg_sesion(s.id, 'espera_hasta_horas', 2);
  t.minimo_alumnos := coalesce(public.cfg_sesion(s.id, 'minimo_personas', 0), 0);
  t.minimo_horas := public.cfg_sesion(s.id, 'minimo_horas', null);
  if p_admin is null and now() < public.apertura_de(p_sesion) then
    raise exception 'Todavía no se puede reservar esa clase';
  end if;
  select * into perfil from public.profiles where id = p_user;
  if not found or (perfil.rol not in ('alumno', 'invitado') and not (perfil.rol = 'admin' and perfil.tambien_alumno)) then
    raise exception 'Solo los alumnos con bono o los invitados pueden reservar';
  end if;
  if exists (select 1 from public.reservas where sesion_id = p_sesion and user_id = p_user and estado = 'reservada') then
    raise exception 'Ya tienes plaza en esta clase';
  end if;
  select count(*) into ocupadas from public.reservas where sesion_id = p_sesion and estado = 'reservada';
  if ocupadas >= s.plazas then raise exception 'La clase está completa'; end if;
  if p_admin is null
     and exists (select 1 from public.lista_espera where sesion_id = p_sesion)
     and now() < s.empieza_en - make_interval(hours => horas_prioridad)
     and not exists (select 1 from public.lista_espera where sesion_id = p_sesion and user_id = p_user) then
    raise exception 'La plaza está reservada para la lista de espera';
  end if;

  -- Invitado/a sin ningún bono: su clase de prueba.
  if perfil.rol = 'invitado' and not exists (
    select 1 from public.bonos where user_id = p_user and servicio = t.servicio and estado = 'activo'
  ) then
    if t.servicio <> 'grupal' then raise exception 'Esta clase no admite clase de prueba'; end if;
    if not perfil.datos_completos then raise exception 'Completa tus datos para reservar la clase de prueba'; end if;
    if public.prueba_gastada(p_user) then raise exception 'Ya has usado tu clase de prueba'; end if;
    select count(*) into ocupadas_prueba from public.reservas
    where sesion_id = p_sesion and (es_prueba or cupo = 'invitado') and estado = 'reservada';
    if ocupadas_prueba >= least(s.plazas_prueba, s.plazas) then
      raise exception 'No quedan plazas de clase de prueba en esta clase';
    end if;
    insert into public.reservas (sesion_id, user_id, bono_id, es_prueba, cupo)
    values (p_sesion, p_user, null, true, 'invitado') returning id into nueva;
    return nueva;
  end if;

  if p_admin is null and not exists (select 1 from public.perfil_servicios where user_id = p_user and servicio = t.servicio) then
    raise exception 'Ya no tienes este servicio. Escribe a Miriam si quieres volver a reservar';
  end if;

  perform public.refrescar_bonos(p_user);
  coste := greatest(1, coalesce(t.creditos, 1));

  -- De todos sus bonos que valen para esta clase, el que antes caduca.
  -- (Miriam puede apuntar con un bono que no la incluya, si no hay otro.)
  select bo.* into b
  from public.bonos bo join public.tipos_bono tb on tb.id = bo.tipo_bono_id
  where bo.user_id = p_user and bo.servicio = t.servicio
    and (bo.estado = 'activo' or (bo.estado = 'en_cola' and bo.activo_desde is not null and bo.activo_desde <= s.empieza_en
      and bo.caduca_en is not null
      and (not tb.requiere_pago or exists (select 1 from public.pagos p where p.bono_id = bo.id and p.estado = 'pagado'))))
    and (bo.caduca_en is null or bo.caduca_en >= s.empieza_en)
    and bo.clases_restantes >= coste
    and public.bono_admite(bo.id, t.disciplina_id, coste)
    and (p_admin is not null or public.tarifa_cubre(bo.tipo_bono_id, t.id))
  order by public.tarifa_cubre(bo.tipo_bono_id, t.id) desc, (bo.estado = 'activo') desc, bo.caduca_en nulls last, bo.creado_en
  limit 1
  for update of bo;

  if b.id is null then
    if exists (select 1 from public.bonos where user_id = p_user and servicio = t.servicio and estado = 'activo'
               and public.tarifa_cubre(tipo_bono_id, t.id) and caduca_en < s.empieza_en) then
      raise exception 'Tu bono caduca antes de esta clase';
    end if;
    if exists (select 1 from public.bonos where user_id = p_user and servicio = t.servicio and estado = 'activo') then
      raise exception 'Tu bono no incluye esta clase o no te quedan créditos';
    end if;
    raise exception 'No tienes ningún bono activo';
  end if;

  if b.modalidad = 'suelta' and p_admin is null and s.empieza_en > now() + interval '24 hours' then
    raise exception 'Todavía no se puede reservar: la clase suelta se abre 24 horas antes';
  end if;

  nombre_cupo := public.cupo_de(p_user, p_sesion);
  if p_admin is null and public.cupo_libre(p_sesion, nombre_cupo) <= 0 then
    raise exception 'La clase está completa';
  end if;

  -- De qué bolsa de créditos sale: la de la disciplina de la clase, y si no, los créditos libres.
  if exists (select 1 from public.bono_creditos where bono_id = b.id) then
    if t.disciplina_id is not null and coalesce(public.bono_pool_restantes(b.id, t.disciplina_id), 0) >= coste then pool := t.disciplina_id::text;
    else pool := 'libre'; end if;
  end if;
  update public.bonos set clases_restantes = clases_restantes - coste where id = b.id;
  insert into public.reservas (sesion_id, user_id, bono_id, creditos, cupo, credito_de)
  values (p_sesion, p_user, b.id, coste, nombre_cupo, pool) returning id into nueva;
  insert into public.movimientos_bono (bono_id, tipo, clases, nota, creado_por)
  values (b.id, 'reserva', -coste, t.nombre || ' · ' || to_char(s.empieza_en at time zone 'Europe/Madrid', 'DD/MM HH24:MI'), p_admin);
  delete from public.lista_espera where sesion_id = p_sesion and user_id = p_user;
  perform public.refrescar_bonos(p_user);
  return nueva;
end; $$;

create or replace function public.crear_clases_rango(p_plantilla uuid, p_desde date, p_hasta date, p_pasadas boolean default false)
returns int language plpgsql security definer set search_path = public as $$
declare
  creadas int := 0; nuevas int; dia date; fila record; inicio timestamptz;
begin
  for dia in select generate_series(p_desde, p_hasta, interval '1 day')::date loop
    for fila in
      select c.*, coalesce(c.plazas, t.plazas_max) as plazas_f, coalesce(c.plazas_prueba, t.plazas_prueba) as prueba_f
      from public.plantilla_clases c join public.tipos_clase t on t.id = c.tipo_id
      where c.plantilla_id = p_plantilla and t.activo and c.dia_semana = extract(isodow from dia)
    loop
      inicio := (dia + fila.hora) at time zone 'Europe/Madrid';
      if p_pasadas or inicio > now() then
        insert into public.sesiones_clase (tipo_id, empieza_en, plazas, plazas_prueba, coach_id, ubicacion, reserva_dias_max, apertura_dia, apertura_min, cierre_min, cancelacion_horas,
          espera_activa, espera_auto, espera_minutos, espera_hasta_horas, minimo_personas, minimo_horas)
        values (fila.tipo_id, inicio, fila.plazas_f, least(fila.prueba_f, fila.plazas_f), fila.coach_id, fila.ubicacion, fila.reserva_dias_max, fila.apertura_dia, fila.apertura_min, fila.cierre_min, fila.cancelacion_horas,
          fila.espera_activa, fila.espera_auto, fila.espera_minutos, fila.espera_hasta_horas, fila.minimo_personas, fila.minimo_horas)
        on conflict (tipo_id, empieza_en) do nothing;
        get diagnostics nuevas = row_count;
        creadas := creadas + nuevas;
      end if;
    end loop;
  end loop;
  return creadas;
end; $$;

revoke all on function public.crear_clases_rango(uuid, date, date, boolean), public.reservar_clase(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.crear_clases_rango(uuid, date, date, boolean), public.reservar_clase(uuid, uuid, uuid) to service_role;
notify pgrst, 'reload schema';

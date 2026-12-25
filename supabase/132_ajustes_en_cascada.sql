-- Ajustes de comportamiento en cascada: ajustes generales -> plantilla (o su hora) -> cada clase.
-- Pegar entero en Supabase > SQL Editor y pulsar Run (después del 131). Se puede repetir. No borra datos.
-- Lo que se deja en blanco hereda del nivel de arriba. Los ajustes generales se guardan como res_<nombre> en la tabla ajustes.

alter table public.sesiones_clase
  add column if not exists reserva_dias_max int,
  add column if not exists apertura_dia int,
  add column if not exists apertura_min int,
  add column if not exists cierre_min int,
  add column if not exists cancelacion_horas int,
  add column if not exists espera_activa int,
  add column if not exists espera_auto int,
  add column if not exists espera_minutos int,
  add column if not exists espera_hasta_horas int,
  add column if not exists minimo_personas int,
  add column if not exists minimo_horas int;
alter table public.plantillas_horario
  add column if not exists reserva_dias_max int,
  add column if not exists apertura_dia int,
  add column if not exists apertura_min int,
  add column if not exists cierre_min int,
  add column if not exists cancelacion_horas int,
  add column if not exists espera_activa int,
  add column if not exists espera_auto int,
  add column if not exists espera_minutos int,
  add column if not exists espera_hasta_horas int,
  add column if not exists minimo_personas int,
  add column if not exists minimo_horas int,
  add column if not exists plazas int,
  add column if not exists plazas_prueba int,
  add column if not exists plazas_fijas_n int;
alter table public.plantilla_clases
  add column if not exists reserva_dias_max int,
  add column if not exists apertura_dia int,
  add column if not exists apertura_min int,
  add column if not exists cierre_min int,
  add column if not exists cancelacion_horas int,
  add column if not exists espera_activa int,
  add column if not exists espera_auto int,
  add column if not exists espera_minutos int,
  add column if not exists espera_hasta_horas int,
  add column if not exists minimo_personas int,
  add column if not exists minimo_horas int,
  add column if not exists plazas int,
  add column if not exists plazas_prueba int,
  add column if not exists plazas_fijas_n int;

insert into public.ajustes (clave, valor) values
  ('res_plazas', '10'), ('res_plazas_prueba', '2'), ('res_plazas_fijas_n', '0'), ('res_reserva_dias_max', '14'),
  ('res_cierre_min', '0'), ('res_cancelacion_horas', '12'), ('res_espera_activa', '1'), ('res_espera_auto', '0'),
  ('res_espera_minutos', '30'), ('res_espera_hasta_horas', '2'), ('res_minimo_personas', '0')
on conflict (clave) do nothing;

drop function if exists public.aplicar_config(uuid, public.tipos_clase);
drop function if exists public.aplicar_config(public.sesiones_clase, public.tipos_clase);

-- Valor de un ajuste para una clase: el suyo; si no, el general; si no, el de por defecto.
create or replace function public.cfg_sesion(p_sesion uuid, p_col text, p_def int)
returns int language sql stable set search_path = public as $$
  select coalesce(
    (select (to_jsonb(s) ->> p_col)::int from public.sesiones_clase s where s.id = p_sesion),
    (select nullif(valor, '')::int from public.ajustes where clave = 'res_' || p_col),
    p_def);
$$;

-- Cuándo se abre una clase para reservar: X días antes, o cada semana a una hora fija (p. ej. domingos a las 12:00 para la semana siguiente).
create or replace function public.apertura_de(p_sesion uuid)
returns timestamptz language plpgsql stable set search_path = public as $$
declare s record; dias int; dia int; minu int; por_dias timestamptz; semanal timestamptz;
begin
  select * into s from public.sesiones_clase where id = p_sesion;
  dias := public.cfg_sesion(p_sesion, 'reserva_dias_max', 14);
  dia := public.cfg_sesion(p_sesion, 'apertura_dia', null);
  minu := coalesce(public.cfg_sesion(p_sesion, 'apertura_min', null), 0);
  por_dias := s.empieza_en - make_interval(days => dias);
  if dia is null then return por_dias; end if;
  semanal := ((date_trunc('week', s.empieza_en at time zone 'Europe/Madrid') - interval '7 days' + make_interval(days => dia - 1, mins => minu)) at time zone 'Europe/Madrid');
  return greatest(por_dias, semanal);
end; $$;

create or replace function public.cupo_de(p_user uuid, p_sesion uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare s record; t record;
begin
  if exists (select 1 from public.profiles where id = p_user and rol = 'invitado') then return 'invitado'; end if;
  select * into s from public.sesiones_clase where id = p_sesion;
  select * into t from public.tipos_clase where id = s.tipo_id;
  -- Plaza fija solo si tiene esa hora como plaza fija; en cualquier otro caso, flexible.
  if exists (select 1 from public.plazas_fijas f where f.user_id = p_user and f.tipo_id = s.tipo_id
      and f.dia_semana = extract(isodow from s.empieza_en at time zone 'Europe/Madrid')
      and f.hora = (s.empieza_en at time zone 'Europe/Madrid')::time) then
    return 'fija';
  end if;
  return 'flexible';
end; $$;

create or replace function public.cupo_libre(p_sesion uuid, p_cupo text)
returns int language plpgsql stable security definer set search_path = public as $$
declare s record; total int; usadas int; liberadas int; tope int;
begin
  select * into s from public.sesiones_clase where id = p_sesion;
  select s.plazas - count(*) into total from public.reservas where sesion_id = p_sesion and estado = 'reservada';
  if s.plazas_fijas_n is null then return total; end if;
  if p_cupo = 'invitado' then
    select count(*) into usadas from public.reservas where sesion_id = p_sesion and estado = 'reservada' and (es_prueba or cupo = 'invitado');
    return least(total, s.plazas_prueba - usadas);
  end if;
  select count(*) into usadas from public.reservas where sesion_id = p_sesion and estado = 'reservada' and cupo = p_cupo;
  if p_cupo = 'fija' then
    tope := s.plazas_fijas_n;
  else
    -- Las plazas fijas que alguien ha anulado ese día pasan a las flexibles.
    select count(*) into liberadas from public.reservas where sesion_id = p_sesion and estado in ('cancelada', 'cancelada_tarde') and cupo = 'fija';
    tope := s.plazas - s.plazas_fijas_n + least(liberadas, s.plazas_fijas_n);
  end if;
  return least(total, tope - usadas);
end; $$;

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
  if s.empieza_en <= now() then raise exception 'La clase ya ha empezado'; end if;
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



create or replace function public.unirse_lista_espera(p_user uuid, p_sesion uuid)
returns int language plpgsql security definer set search_path = public as $$
declare s record; t record; posicion int;
begin
  select * into s from public.sesiones_clase where id = p_sesion for update;
  if not found then raise exception 'Clase no encontrada'; end if;
  if s.estado <> 'programada' then raise exception 'La clase está cancelada'; end if;
  if s.empieza_en <= now() then raise exception 'La clase ya ha empezado'; end if;
  select * into t from public.tipos_clase where id = s.tipo_id;
  t.reserva_dias_max := public.cfg_sesion(s.id, 'reserva_dias_max', 14);
  t.cancelacion_horas := public.cfg_sesion(s.id, 'cancelacion_horas', 12);
  t.lista_espera := public.cfg_sesion(s.id, 'espera_activa', 1) = 1;
  t.espera_auto := public.cfg_sesion(s.id, 'espera_auto', 0) = 1;
  t.espera_minutos := public.cfg_sesion(s.id, 'espera_minutos', 30);
  t.espera_hasta_horas := public.cfg_sesion(s.id, 'espera_hasta_horas', 2);
  t.minimo_alumnos := coalesce(public.cfg_sesion(s.id, 'minimo_personas', 0), 0);
  t.minimo_horas := public.cfg_sesion(s.id, 'minimo_horas', null);
  if not t.lista_espera then raise exception 'Esta clase no tiene lista de espera'; end if;
  if not exists (select 1 from public.profiles where id = p_user and rol = 'alumno') then
    raise exception 'Solo los alumnos pueden apuntarse a la lista de espera';
  end if;
  if exists (select 1 from public.reservas where sesion_id = p_sesion and user_id = p_user and estado = 'reservada') then
    raise exception 'Ya tienes plaza en esta clase';
  end if;
  if public.cupo_libre(p_sesion, public.cupo_de(p_user, p_sesion)) > 0 then
    raise exception 'La clase todavía tiene plazas libres';
  end if;
  perform public.refrescar_bonos(p_user);
  if not exists (select 1 from public.bonos where user_id = p_user and servicio = t.servicio and estado = 'activo'
                 and public.tarifa_cubre(tipo_bono_id, t.id) and (caduca_en is null or caduca_en >= s.empieza_en)) then
    raise exception 'No tienes ningún bono activo';
  end if;
  insert into public.lista_espera (sesion_id, user_id) values (p_sesion, p_user) on conflict (sesion_id, user_id) do nothing;
  select count(*) into posicion from public.lista_espera l
  where l.sesion_id = p_sesion and l.creado_en <= (select l2.creado_en from public.lista_espera l2 where l2.sesion_id = p_sesion and l2.user_id = p_user);
  return posicion;
end; $$;


create or replace function public.avanzar_espera(p_sesion uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare s record; t record; e record;
begin
  select * into s from public.sesiones_clase where id = p_sesion for update;
  if not found or s.estado <> 'programada' then return null; end if;
  select * into t from public.tipos_clase where id = s.tipo_id;
  t.reserva_dias_max := public.cfg_sesion(s.id, 'reserva_dias_max', 14);
  t.cancelacion_horas := public.cfg_sesion(s.id, 'cancelacion_horas', 12);
  t.lista_espera := public.cfg_sesion(s.id, 'espera_activa', 1) = 1;
  t.espera_auto := public.cfg_sesion(s.id, 'espera_auto', 0) = 1;
  t.espera_minutos := public.cfg_sesion(s.id, 'espera_minutos', 30);
  t.espera_hasta_horas := public.cfg_sesion(s.id, 'espera_hasta_horas', 2);
  t.minimo_alumnos := coalesce(public.cfg_sesion(s.id, 'minimo_personas', 0), 0);
  t.minimo_horas := public.cfg_sesion(s.id, 'minimo_horas', null);
  if not t.lista_espera or (not t.espera_auto and t.espera_minutos is null) then return null; end if;
  if now() >= s.empieza_en - make_interval(hours => coalesce(t.espera_hasta_horas, 0)) then
    update public.lista_espera set ofrecida_hasta = null where sesion_id = p_sesion;
    return null;
  end if;
  delete from public.lista_espera where sesion_id = p_sesion and ofrecida_hasta <= now();
  loop
    if exists (select 1 from public.lista_espera where sesion_id = p_sesion and ofrecida_hasta > now()) then return null; end if;
    -- La primera persona de la lista para cuyo tipo de plaza haya hueco.
    select * into e from public.lista_espera l
    where l.sesion_id = p_sesion and public.cupo_libre(p_sesion, public.cupo_de(l.user_id, p_sesion)) > 0
    order by l.creado_en limit 1;
    if not found then return null; end if;
    if t.espera_auto then
      begin
        perform public.reservar_clase(e.user_id, p_sesion, null);
        delete from public.lista_espera where id = e.id;
        return e.user_id;
      exception when others then
        delete from public.lista_espera where id = e.id;
      end;
    else
      update public.lista_espera set ofrecida_hasta =
        least(now() + make_interval(mins => t.espera_minutos), s.empieza_en - make_interval(hours => coalesce(t.espera_hasta_horas, 0)))
      where id = e.id;
      return e.user_id;
    end if;
  end loop;
end; $$;


create or replace function public.cancelar_reserva(
  p_user uuid, p_reserva uuid, p_admin uuid default null, p_devolver boolean default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  s record;
  devolver boolean;
  devuelta boolean := false;
  horas int;
  serv text;
  horas_tipo int;
  sin_servicio boolean := false;
begin
  select * into r from public.reservas where id = p_reserva for update;
  if not found then
    raise exception 'Reserva no encontrada';
  end if;
  if p_admin is null and r.user_id <> p_user then
    raise exception 'Esa reserva no es tuya';
  end if;
  if r.estado <> 'reservada' then
    raise exception 'La reserva ya estaba cancelada';
  end if;

  select * into s from public.sesiones_clase where id = r.sesion_id;
  select t.servicio into serv from public.tipos_clase t where t.id = s.tipo_id;
  horas := public.cfg_sesion(s.id, 'cancelacion_horas', 12);

  if p_admin is null then
    if s.empieza_en <= now() then
      raise exception 'La clase ya ha empezado';
    end if;
    devolver := now() <= s.empieza_en - make_interval(hours => horas);
  else
    devolver := coalesce(p_devolver, true);
  end if;

  -- Si ya no tiene ese servicio, puede cancelar pero no se le devuelve la clase.
  sin_servicio := p_admin is null and not r.es_prueba and not exists (
    select 1 from public.perfil_servicios where user_id = r.user_id and servicio = serv
  );

  update public.reservas
  set estado = case when devolver then 'cancelada' else 'cancelada_tarde' end,
      cancelada_en = now()
  where id = r.id;
  if sin_servicio then
    devolver := false;
    update public.reservas set estado = 'cancelada' where id = r.id;
  end if;

  if r.es_prueba then
    devuelta := devolver;
    update public.reservas set clase_devuelta = devuelta where id = r.id;
  elsif devolver and r.bono_id is not null then
    devuelta := public.devolver_clase_a_bono(r.bono_id, r.creditos, 'Cancelación de reserva', p_admin);
    update public.reservas set clase_devuelta = devuelta where id = r.id;
  end if;

  return case when devuelta then 'devuelta' else 'perdida' end;
end;
$$;


create or replace function public.reservar_propia(p_user uuid, p_sesion uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  s record; cierre int; libres int; v uuid;
begin
  select * into s from public.sesiones_clase where id = p_sesion for update;
  if not found then raise exception 'Clase no encontrada'; end if;
  cierre := public.cfg_sesion(p_sesion, 'cierre_min', 0);
  if cierre > 0 and now() > s.empieza_en - make_interval(mins => cierre)
     and not exists (select 1 from public.lista_espera where sesion_id = p_sesion and user_id = p_user and ofrecida_hasta > now()) then
    raise exception 'Reservas cerradas';
  end if;
  select s.plazas - count(*) into libres from public.reservas where sesion_id = p_sesion and estado = 'reservada';
  if libres > 0 and libres <= (select count(*) from public.lista_espera where sesion_id = p_sesion and ofrecida_hasta > now() and user_id <> p_user) then
    raise exception 'Turno de otra persona';
  end if;
  v := public.reservar_clase(p_user, p_sesion, null);
  delete from public.lista_espera where sesion_id = p_sesion and user_id = p_user;
  return v;
end; $$;

-- Cancela las clases que, llegada su hora límite, no tienen el mínimo de personas. Devuelve las canceladas.
create or replace function public.cancelar_sin_minimo()
returns setof uuid language plpgsql security definer set search_path = public as $$
declare c record; mh int; mp int;
begin
  for c in select s.id, s.empieza_en from public.sesiones_clase s where s.estado = 'programada' and s.empieza_en > now() and s.empieza_en <= now() + interval '10 days' loop
    mh := public.cfg_sesion(c.id, 'minimo_horas', null);
    mp := coalesce(public.cfg_sesion(c.id, 'minimo_personas', 0), 0);
    if mh is not null and mp > 0 and c.empieza_en <= now() + make_interval(hours => mh)
       and (select count(*) from public.reservas r where r.sesion_id = c.id and r.estado = 'reservada') < mp then
      perform public.cancelar_clase(c.id, 'No se llegó al mínimo', 0, null);
      return next c.id;
    end if;
  end loop;
end; $$;

revoke all on function public.cfg_sesion(uuid, text, int), public.apertura_de(uuid), public.reservar_propia(uuid, uuid), public.cancelar_sin_minimo(),
  public.cupo_de(uuid, uuid), public.cupo_libre(uuid, text), public.reservar_clase(uuid, uuid, uuid), public.unirse_lista_espera(uuid, uuid),
  public.avanzar_espera(uuid), public.cancelar_reserva(uuid, uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.cfg_sesion(uuid, text, int), public.apertura_de(uuid), public.reservar_propia(uuid, uuid), public.cancelar_sin_minimo(),
  public.cupo_de(uuid, uuid), public.cupo_libre(uuid, text), public.reservar_clase(uuid, uuid, uuid), public.unirse_lista_espera(uuid, uuid),
  public.avanzar_espera(uuid), public.cancelar_reserva(uuid, uuid, uuid, boolean) to service_role;

notify pgrst, 'reload schema';

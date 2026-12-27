-- Plazas fijas: salen puestas al publicar el horario, y quien cancela a tiempo tiene un plazo para recuperar la clase en otro hueco.
alter table public.reservas add column if not exists recuperar_hasta timestamptz; -- cancelada de plaza fija: hasta cuándo se puede recuperar
alter table public.reservas add column if not exists recupera uuid references public.reservas(id) on delete set null; -- reserva que recupera a otra

-- Quién tiene plaza fija en esta clase: según la plantilla publicada para ese día.
create or replace function public.fijas_sesion(p_sesion uuid)
returns table (user_id uuid) language plpgsql stable security definer set search_path = public as $$
declare s record; dia date; pl uuid;
begin
  select * into s from public.sesiones_clase where id = p_sesion;
  dia := (s.empieza_en at time zone 'Europe/Madrid')::date;
  select p.plantilla_id into pl from public.publicaciones_horario p where p.desde <= dia and p.hasta >= dia order by p.creado_en desc limit 1;
  if pl is null then
    return query select f.user_id from public.plazas_fijas f where f.tipo_id = s.tipo_id
      and f.dia_semana = extract(isodow from dia) and f.hora = (s.empieza_en at time zone 'Europe/Madrid')::time;
  else
    return query select f.user_id from public.plantilla_fijas f where f.plantilla_id = pl and f.tipo_id = s.tipo_id
      and f.dia_semana = extract(isodow from dia) and f.hora = (s.empieza_en at time zone 'Europe/Madrid')::time;
  end if;
end; $$;

create or replace function public.fijas_de_sesiones(p_sesiones uuid[])
returns table (sesion_id uuid, user_id uuid) language sql stable security definer set search_path = public as $$
  select s, f.user_id from unnest(p_sesiones) s, lateral public.fijas_sesion(s) f;
$$;

create or replace function public.es_fija(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.plazas_fijas where user_id = p_user)
    or exists (select 1 from public.plantilla_fijas f join public.publicaciones_horario p on p.plantilla_id = f.plantilla_id
               where f.user_id = p_user and p.hasta >= (now() at time zone 'Europe/Madrid')::date);
$$;

create or replace function public.fijas_de(p_sesion uuid)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.fijas_sesion(p_sesion);
$$;

create or replace function public.cupo_de(p_user uuid, p_sesion uuid)
returns text language plpgsql stable security definer set search_path = public as $$
begin
  if exists (select 1 from public.profiles where id = p_user and rol = 'invitado') then return 'invitado'; end if;
  if exists (select 1 from public.fijas_sesion(p_sesion) f where f.user_id = p_user) then return 'fija'; end if;
  return 'flexible';
end; $$;

-- Las clases por recuperar que todavía no se han usado. Con una clase, solo las que valen para ella.
create or replace function public.recuperables(p_user uuid, p_sesion uuid default null)
returns table (id uuid, hasta timestamptz, bono_id uuid, creditos int, credito_de text)
language sql stable security definer set search_path = public as $$
  select o.id, o.recuperar_hasta, o.bono_id, o.creditos, o.credito_de
  from public.reservas o
  join public.sesiones_clase os on os.id = o.sesion_id
  join public.tipos_clase ot on ot.id = os.tipo_id
  left join public.bonos b on b.id = o.bono_id
  left join public.sesiones_clase s on s.id = p_sesion
  left join public.tipos_clase t on t.id = s.tipo_id
  where o.user_id = p_user and o.estado in ('cancelada', 'cancelada_clase') and o.recuperar_hasta >= now()
    and not exists (select 1 from public.reservas r where r.recupera = o.id and r.estado in ('reservada', 'cancelada_tarde'))
    and (p_sesion is null or (s.empieza_en <= o.recuperar_hasta and t.servicio = ot.servicio and public.tarifa_cubre(b.tipo_bono_id, t.id)))
  order by o.recuperar_hasta;
$$;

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
  -- Las plazas fijas se apuntan en cuanto se publica el horario, sin esperar a que se abran las reservas.
  if p_admin is null and coalesce(current_setting('calis.fija', true), '') <> '1' and now() < public.apertura_de(p_sesion) then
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

  if b.modalidad = 'suelta' and p_admin is null and coalesce(current_setting('calis.fija', true), '') <> '1' and s.empieza_en > now() + interval '24 hours' then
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

-- Quien tiene plaza fija solo reserva la suya, salvo que tenga una clase por recuperar.
create or replace function public.reservar_propia(p_user uuid, p_sesion uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare s record; rec record; cierre int; libres int; v uuid; fija boolean; cupo text;
begin
  select * into s from public.sesiones_clase where id = p_sesion for update;
  if not found then raise exception 'Clase no encontrada'; end if;
  fija := public.es_fija(p_user);
  cupo := public.cupo_de(p_user, p_sesion);
  select * into rec from public.recuperables(p_user, p_sesion) limit 1;
  if fija and cupo <> 'fija' and rec.id is null then raise exception 'Tienes plaza fija'; end if;
  cierre := public.cfg_sesion(p_sesion, 'cierre_min', 0);
  if cierre > 0 and now() > s.empieza_en - make_interval(mins => cierre)
     and not exists (select 1 from public.lista_espera where sesion_id = p_sesion and user_id = p_user and ofrecida_hasta > now()) then
    raise exception 'Reservas cerradas';
  end if;
  select s.plazas - count(*) into libres from public.reservas where sesion_id = p_sesion and estado = 'reservada';
  if libres > 0 and libres <= (select count(*) from public.lista_espera where sesion_id = p_sesion and ofrecida_hasta > now() and user_id <> p_user) then
    raise exception 'Turno de otra persona';
  end if;
  if rec.id is not null then
    if s.estado <> 'programada' then raise exception 'La clase está cancelada'; end if;
    if s.empieza_en <= now() then raise exception 'La clase ya ha empezado'; end if;
    if now() < public.apertura_de(p_sesion) then raise exception 'Todavía no se puede reservar esa clase'; end if;
    if exists (select 1 from public.reservas where sesion_id = p_sesion and user_id = p_user and estado = 'reservada') then raise exception 'Ya tienes plaza en esta clase'; end if;
    if libres <= 0 or public.cupo_libre(p_sesion, cupo) <= 0 then raise exception 'La clase está completa'; end if;
    insert into public.reservas (sesion_id, user_id, bono_id, creditos, cupo, credito_de, recupera)
    values (p_sesion, p_user, rec.bono_id, rec.creditos, cupo, rec.credito_de, rec.id) returning id into v;
  else
    v := public.reservar_clase(p_user, p_sesion, null);
  end if;
  delete from public.lista_espera where sesion_id = p_sesion and user_id = p_user;
  return v;
end; $$;

create or replace function public.espera_sin_plaza_fija() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.es_fija(new.user_id) and public.cupo_de(new.user_id, new.sesion_id) <> 'fija'
     and not exists (select 1 from public.recuperables(new.user_id, new.sesion_id)) then
    raise exception 'Tienes plaza fija';
  end if;
  return new;
end; $$;

create or replace function public.cancelar_reserva(p_user uuid, p_reserva uuid, p_admin uuid default null, p_devolver boolean default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  r record; s record; devolver boolean; devuelta boolean := false; serv text; sin_servicio boolean := false;
  dias int := public.ajuste_numero('recuperacion_dias', 30);
begin
  select * into r from public.reservas where id = p_reserva for update;
  if not found then raise exception 'Reserva no encontrada'; end if;
  if p_admin is null and r.user_id <> p_user then raise exception 'Esa reserva no es tuya'; end if;
  if r.estado <> 'reservada' then raise exception 'La reserva ya estaba cancelada'; end if;
  select * into s from public.sesiones_clase where id = r.sesion_id;
  select t.servicio into serv from public.tipos_clase t where t.id = s.tipo_id;
  if p_admin is null then
    if s.empieza_en <= now() then raise exception 'La clase ya ha empezado'; end if;
    devolver := now() <= s.empieza_en - make_interval(hours => public.cfg_sesion(s.id, 'cancelacion_horas', 12));
  else
    devolver := coalesce(p_devolver, true);
  end if;
  sin_servicio := p_admin is null and not r.es_prueba and not exists (select 1 from public.perfil_servicios where user_id = r.user_id and servicio = serv);
  update public.reservas set estado = case when devolver or sin_servicio then 'cancelada' else 'cancelada_tarde' end, cancelada_en = now() where id = r.id;
  if sin_servicio then return 'perdida'; end if;

  -- Una clase recuperada: si se cancela a tiempo, vuelve a quedar por recuperar.
  if r.recupera is not null then return case when devolver then 'recupera' else 'perdida' end; end if;
  -- Plaza fija cancelada a tiempo: no vuelve a la tarifa, se recupera en otro hueco dentro del plazo.
  if devolver and r.cupo = 'fija' and not r.es_prueba and r.bono_id is not null and dias > 0 then
    update public.reservas set recuperar_hasta = now() + make_interval(days => dias), clase_devuelta = false where id = r.id;
    return 'recupera';
  end if;

  if r.es_prueba then
    devuelta := devolver;
    update public.reservas set clase_devuelta = devuelta where id = r.id;
  elsif devolver and r.bono_id is not null then
    devuelta := public.devolver_clase_a_bono(r.bono_id, r.creditos, 'Cancelación de reserva', p_admin);
    update public.reservas set clase_devuelta = devuelta where id = r.id;
  end if;
  return case when devuelta then 'devuelta' else 'perdida' end;
end; $$;

create or replace function public.cancelar_clase(p_sesion uuid, p_motivo text, p_dias int, p_admin uuid)
returns int language plpgsql security definer set search_path = public as $$
declare
  s record; r record; total int := 0; devuelta boolean;
  dias int := public.ajuste_numero('recuperacion_dias', 30);
begin
  if p_dias < 0 or p_dias > 60 then raise exception 'Los días de ampliación deben estar entre 0 y 60'; end if;
  select * into s from public.sesiones_clase where id = p_sesion for update;
  if not found then raise exception 'Clase no encontrada'; end if;
  if s.estado = 'cancelada' then raise exception 'La clase ya está cancelada'; end if;
  update public.sesiones_clase set estado = 'cancelada', motivo_cancelacion = nullif(p_motivo, '') where id = p_sesion;
  delete from public.lista_espera where sesion_id = p_sesion;
  for r in select * from public.reservas where sesion_id = p_sesion and estado = 'reservada' order by creado_en for update loop
    update public.reservas set estado = 'cancelada_clase', cancelada_en = now() where id = r.id;
    devuelta := false;
    if r.es_prueba then
      devuelta := true; -- conserva su clase de prueba
    elsif r.recupera is not null then
      -- Vuelve a estar por recuperar, con el plazo renovado.
      update public.reservas set recuperar_hasta = greatest(recuperar_hasta, now() + make_interval(days => dias)) where id = r.recupera;
    elsif r.cupo = 'fija' and r.bono_id is not null and dias > 0 then
      update public.reservas set recuperar_hasta = now() + make_interval(days => dias) where id = r.id;
    elsif r.bono_id is not null then
      devuelta := public.devolver_clase_a_bono(r.bono_id, r.creditos, 'Clase cancelada' || coalesce(': ' || nullif(p_motivo, ''), ''), p_admin);
      if devuelta and p_dias > 0 then
        update public.bonos set caduca_en = caduca_en + make_interval(days => p_dias) where id = r.bono_id and caduca_en is not null;
        insert into public.movimientos_bono (bono_id, tipo, dias, nota, creado_por) values (r.bono_id, 'ampliacion', p_dias, 'Ampliación por clase cancelada', p_admin);
      end if;
    end if;
    update public.reservas set clase_devuelta = devuelta where id = r.id;
    total := total + 1;
  end loop;
  return total;
end; $$;

-- Si alguien deja de ser fijo en una hora, se sueltan sus reservas automáticas futuras y vuelven a su tarifa.
create or replace function public.soltar_fijas()
returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in
    select x.* from public.reservas x join public.sesiones_clase s on s.id = x.sesion_id
    where x.estado = 'reservada' and x.cupo = 'fija' and x.recupera is null and s.empieza_en > now()
      and not exists (select 1 from public.fijas_sesion(x.sesion_id) f where f.user_id = x.user_id)
    for update of x
  loop
    if r.bono_id is not null then perform public.devolver_clase_a_bono(r.bono_id, r.creditos, 'Deja la plaza fija', null); end if;
    delete from public.reservas where id = r.id;
    n := n + 1;
  end loop;
  return n;
end; $$;

-- Apunta a cada persona fija en todas las clases publicadas, por orden, mientras tenga créditos.
create or replace function public.reservar_fijas()
returns int language plpgsql security definer set search_path = public as $$
declare c record; n int := 0;
begin
  perform public.soltar_fijas();
  perform set_config('calis.fija', '1', true);
  for c in
    select f.user_id, s.id as sesion from public.sesiones_clase s, lateral public.fijas_sesion(s.id) f
    where s.estado = 'programada' and s.empieza_en > now()
      and not exists (select 1 from public.reservas r where r.sesion_id = s.id and r.user_id = f.user_id)
      and not exists (
        select 1 from public.pagos p join public.bonos b on b.id = p.bono_id
        where p.user_id = f.user_id and p.estado = 'pendiente' and b.estado <> 'anulado' and b.servicio <> 'online'
          and coalesce(p.vence_en, (p.creado_en at time zone 'Europe/Madrid')::date) < (now() at time zone 'Europe/Madrid')::date - 7)
    order by s.empieza_en
  loop
    begin
      perform public.reservar_clase(c.user_id, c.sesion, null);
      n := n + 1;
    exception when others then null; -- sin créditos o completa: se deja para la próxima
    end;
  end loop;
  perform set_config('calis.fija', '', true);
  return n;
end; $$;

revoke all on function public.fijas_sesion(uuid), public.fijas_de_sesiones(uuid[]), public.es_fija(uuid), public.fijas_de(uuid), public.cupo_de(uuid, uuid), public.recuperables(uuid, uuid),
  public.reservar_clase(uuid, uuid, uuid), public.reservar_propia(uuid, uuid), public.cancelar_reserva(uuid, uuid, uuid, boolean), public.cancelar_clase(uuid, text, int, uuid), public.soltar_fijas(), public.reservar_fijas() from public, anon, authenticated;
grant execute on function public.fijas_sesion(uuid), public.fijas_de_sesiones(uuid[]), public.es_fija(uuid), public.fijas_de(uuid), public.cupo_de(uuid, uuid), public.recuperables(uuid, uuid),
  public.reservar_clase(uuid, uuid, uuid), public.reservar_propia(uuid, uuid), public.cancelar_reserva(uuid, uuid, uuid, boolean), public.cancelar_clase(uuid, text, int, uuid), public.soltar_fijas(), public.reservar_fijas() to service_role;
notify pgrst, 'reload schema';

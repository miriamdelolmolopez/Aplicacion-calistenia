-- 109: reservar con una tarifa que empieza más adelante y cambiar sus fechas.
--  · Se puede reservar hoy una clase que cae dentro de las fechas de una tarifa ya pagada (o que no exige pago) que aún no ha empezado.
--  · Se pueden cambiar las fechas de una tarifa que está en espera.
-- No cambia ni borra datos: solo redefine tres funciones.

create or replace function public.reservar_clase(
  p_user uuid, p_sesion uuid, p_admin uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  s record;
  t record;
  b record;
  futura record;
  perfil record;
  nombre_tipo text;
  ocupadas int;
  ocupadas_prueba int;
  nueva uuid;
  dias_max int;
  coste int := 1;
  horas_prioridad int := public.ajuste_numero('espera_prioridad_horas', 2);
begin
  select * into s from public.sesiones_clase where id = p_sesion for update;
  if not found then
    raise exception 'Clase no encontrada';
  end if;
  if s.estado <> 'programada' then
    raise exception 'La clase está cancelada';
  end if;
  if s.empieza_en <= now() then
    raise exception 'La clase ya ha empezado';
  end if;
  select * into t from public.tipos_clase where id = s.tipo_id;
  dias_max := coalesce(t.reserva_dias_max, public.ajuste_numero('reserva_dias_max', 14));
  if p_admin is null and s.empieza_en > now() + make_interval(days => dias_max) then
    raise exception 'Todavía no se puede reservar esa clase';
  end if;
  select * into perfil from public.profiles where id = p_user;
  if not found or (perfil.rol not in ('alumno', 'invitado') and not (perfil.rol = 'admin' and perfil.tambien_alumno)) then
    raise exception 'Solo los alumnos con bono o los invitados pueden reservar';
  end if;

  if exists (
    select 1 from public.reservas
    where sesion_id = p_sesion and user_id = p_user and estado = 'reservada'
  ) then
    raise exception 'Ya tienes plaza en esta clase';
  end if;

  select count(*) into ocupadas
  from public.reservas where sesion_id = p_sesion and estado = 'reservada';
  if ocupadas >= s.plazas then
    raise exception 'La clase está completa';
  end if;

  -- Mientras haya lista de espera, la plaza libre es solo para ella
  -- (hasta las horas de prioridad antes de la clase).
  if p_admin is null
     and exists (select 1 from public.lista_espera where sesion_id = p_sesion)
     and now() < s.empieza_en - make_interval(hours => horas_prioridad)
     and not exists (
       select 1 from public.lista_espera where sesion_id = p_sesion and user_id = p_user
     ) then
    raise exception 'La plaza está reservada para la lista de espera';
  end if;

  select nombre into nombre_tipo from public.tipos_clase where id = s.tipo_id;

  -- INVITADO: clase de prueba gratuita, sin bono.
  -- (si tiene una prueba gratuita activa de este servicio, reserva con ella como una alumna)
  if perfil.rol = 'invitado' and not exists (
    select 1 from public.bonos
    where user_id = p_user and servicio = t.servicio and estado = 'activo'
  ) then
    if t.servicio <> 'grupal' then
      raise exception 'Esta clase no admite clase de prueba';
    end if;
    if not perfil.datos_completos then
      raise exception 'Completa tus datos para reservar la clase de prueba';
    end if;
    if public.prueba_gastada(p_user) then
      raise exception 'Ya has usado tu clase de prueba';
    end if;

    select count(*) into ocupadas_prueba
    from public.reservas
    where sesion_id = p_sesion and es_prueba and estado = 'reservada';
    if ocupadas_prueba >= least(s.plazas_prueba, s.plazas) then
      raise exception 'No quedan plazas de clase de prueba en esta clase';
    end if;

    insert into public.reservas (sesion_id, user_id, bono_id, es_prueba)
    values (p_sesion, p_user, null, true)
    returning id into nueva;
    return nueva;
  end if;

  -- ALUMNO: solo puede reservar clases de un servicio que tenga (Miriam sí puede, en su nombre).
  if p_admin is null and not exists (
    select 1 from public.perfil_servicios where user_id = p_user and servicio = t.servicio
  ) then
    raise exception 'Ya no tienes este servicio. Escribe a Miriam si quieres volver a reservar';
  end if;

  -- Se descuenta una clase de su bono.
  perform public.refrescar_bonos(p_user);

  coste := greatest(1, coalesce(t.creditos, 1));

  -- Primero la tarifa en marcha.
  select * into b from public.bonos
  where user_id = p_user and servicio = t.servicio and estado = 'activo'
  for update;

  -- Si no hay, o no llega a esa clase, vale una tarifa ya comprada que empieza más adelante,
  -- siempre que la clase caiga dentro de sus fechas (por ejemplo: empieza mañana y hoy se reserva la de mañana).
  if b.id is null or (b.caduca_en is not null and b.caduca_en < s.empieza_en) or b.clases_restantes < coste then
    select bo.* into futura
    from public.bonos bo
    join public.tipos_bono tb on tb.id = bo.tipo_bono_id
    where bo.user_id = p_user and bo.servicio = t.servicio and bo.estado = 'en_cola'
      and bo.activo_desde is not null and bo.activo_desde <= s.empieza_en
      and bo.caduca_en is not null and bo.caduca_en >= s.empieza_en
      and bo.clases_restantes >= coste
      and (not tb.requiere_pago or exists (select 1 from public.pagos p where p.bono_id = bo.id and p.estado = 'pagado'))
    order by bo.caduca_en, bo.creado_en
    limit 1
    for update of bo;

    if futura.id is not null then
      b := futura;
    elsif b.id is null then
      raise exception 'No tienes ningún bono activo';
    elsif b.caduca_en is not null and b.caduca_en < s.empieza_en then
      raise exception 'Tu bono caduca antes de esta clase';
    else
      raise exception 'Esta clase gasta % créditos y solo te quedan %', coste, b.clases_restantes;
    end if;
  end if;

  update public.bonos set clases_restantes = clases_restantes - coste where id = b.id;

  insert into public.reservas (sesion_id, user_id, bono_id, creditos)
  values (p_sesion, p_user, b.id, coste)
  returning id into nueva;

  insert into public.movimientos_bono (bono_id, tipo, clases, nota, creado_por)
  values (
    b.id, 'reserva', -coste,
    nombre_tipo || ' · ' || to_char(s.empieza_en at time zone 'Europe/Madrid', 'DD/MM HH24:MI'),
    p_admin
  );

  -- Si estaba en la lista de espera, sale de ella.
  delete from public.lista_espera where sesion_id = p_sesion and user_id = p_user;

  perform public.refrescar_bonos(p_user);
  return nueva;
end;
$$;

revoke all on function public.reservar_clase(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.reservar_clase(uuid, uuid, uuid) to service_role;

create or replace function public.refrescar_bonos(p_user uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  fila record;
begin
  update public.bonos set estado = 'caducado'
  where estado = 'en_cola' and caduca_en <= now()
    and (p_user is null or user_id = p_user);

  for fila in
    select id from public.bonos
    where estado = 'activo' and caduca_en <= now()
      and (p_user is null or user_id = p_user)
  loop
    update public.bonos set estado = 'caducado' where id = fila.id;
    insert into public.movimientos_bono (bono_id, tipo, nota)
    values (fila.id, 'caducidad', 'Ha caducado');
  end loop;

  for fila in
    select id from public.bonos
    where estado = 'activo' and clases_restantes = 0
      and (p_user is null or user_id = p_user)
  loop
    update public.bonos set estado = 'agotado' where id = fila.id;
    insert into public.movimientos_bono (bono_id, tipo, nota)
    values (fila.id, 'agotado', 'Sin clases');
  end loop;

  -- Una tarifa que esperaba su fecha y ya tenía todas las clases reservadas: al llegar el día cuenta como agotada (sigue en vigor).
  update public.bonos set estado = 'agotado'
  where estado = 'en_cola' and clases_restantes = 0
    and activo_desde is not null and activo_desde <= now() and caduca_en > now()
    and (p_user is null or user_id = p_user);

  for fila in
    select distinct user_id, servicio from public.bonos
    where estado = 'en_cola'
      and (p_user is null or user_id = p_user)
  loop
    perform public.activar_siguiente(fila.user_id, fila.servicio);
  end loop;
end;
$$;

create or replace function public.cambiar_bono(
  p_bono uuid, p_tipo uuid, p_desde timestamptz, p_hasta timestamptz, p_nota text, p_admin uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  b record;
  t record;
  antes text;
  usadas int;
  restantes int;
  nuevo_desde timestamptz;
  nuevo_hasta timestamptz;
  combo boolean;
begin
  select * into b from public.bonos where id = p_bono for update;
  if not found then
    raise exception 'Bono no encontrado';
  end if;
  if b.estado not in ('activo', 'en_cola', 'caducado', 'agotado') then
    raise exception 'Solo se pueden cambiar bonos activos, en espera, caducados o agotados';
  end if;

  -- Cambio de tarifa
  if p_tipo is not null and p_tipo <> b.tipo_bono_id then
    select * into t from public.tipos_bono where id = p_tipo;
    if not found then
      raise exception 'Tarifa no encontrada';
    end if;

    select exists (
      select 1 from public.bonos o
      where o.user_id = b.user_id and o.tipo_bono_id = b.tipo_bono_id and o.creado_en = b.creado_en and o.id <> b.id
    ) into combo;
    if combo then
      raise exception 'Esta tarifa es combinada: cambia solo sus fechas, no la tarifa';
    end if;

    if b.estado = 'activo' and t.servicio <> b.servicio and exists (
      select 1 from public.bonos o
      where o.user_id = b.user_id and o.servicio = t.servicio and o.estado = 'activo' and o.id <> b.id
    ) then
      raise exception 'Ya tiene un bono activo de ese servicio';
    end if;

    select nombre into antes from public.tipos_bono where id = b.tipo_bono_id;
    usadas := b.clases_total - b.clases_restantes;
    restantes := greatest(t.clases - usadas, 0);

    update public.bonos
    set tipo_bono_id = t.id,
        servicio = t.servicio,
        clases_total = t.clases,
        clases_restantes = restantes,
        validez_dias = t.validez_dias
    where id = b.id;

    insert into public.movimientos_bono (bono_id, tipo, clases, nota, creado_por)
    values (
      b.id, 'ajuste', restantes - b.clases_restantes,
      'Cambio de tarifa: ' || coalesce(antes, '') || ' → ' || t.nombre || coalesce(' · ' || nullif(p_nota, ''), ''),
      p_admin
    );
  end if;

  -- Cambio de fechas (también en una tarifa que todavía no ha empezado)
  if p_desde is not null or p_hasta is not null then
    if b.estado not in ('activo', 'en_cola', 'caducado', 'agotado') then
      raise exception 'Las fechas solo se cambian en un bono activo, en espera, caducado o agotado';
    end if;
    nuevo_desde := coalesce(p_desde, b.activo_desde);
    nuevo_hasta := coalesce(p_hasta, b.caduca_en);
    if nuevo_desde is null or nuevo_hasta is null or nuevo_hasta <= nuevo_desde then
      raise exception 'La fecha de fin tiene que ser posterior a la de inicio';
    end if;

    update public.bonos set activo_desde = nuevo_desde, caduca_en = nuevo_hasta where id = b.id;

    -- Si pasa a empezar en el futuro y todavía no se ha usado, espera hasta ese día.
    if b.estado = 'activo' and nuevo_desde > now() and b.clases_restantes = b.clases_total then
      update public.bonos set estado = 'en_cola' where id = b.id;
    end if;

    -- Un bono caducado o agotado vuelve a estar activo si, con las nuevas fechas, todavía no ha caducado y le quedan clases.
    if b.estado in ('caducado', 'agotado') and nuevo_hasta > now() and (select clases_restantes from public.bonos where id = b.id) > 0 then
      if exists (
        select 1 from public.bonos o
        where o.user_id = b.user_id and o.servicio = (select servicio from public.bonos where id = b.id) and o.estado = 'activo' and o.id <> b.id
      ) then
        raise exception 'Ya tiene un bono activo de ese servicio';
      end if;
      update public.bonos set estado = 'activo' where id = b.id;
      insert into public.movimientos_bono (bono_id, tipo, nota, creado_por)
      values (b.id, 'ajuste', 'Reactivado al cambiar las fechas', p_admin);
    end if;

    insert into public.movimientos_bono (bono_id, tipo, dias, nota, creado_por)
    values (
      b.id, 'ajuste',
      round(extract(epoch from (nuevo_hasta - coalesce(b.caduca_en, nuevo_hasta))) / 86400)::int,
      'Fechas: ' || coalesce(to_char(b.activo_desde at time zone 'Europe/Madrid', 'DD/MM/YYYY'), 'sin fecha') || ' – ' || coalesce(to_char(b.caduca_en at time zone 'Europe/Madrid', 'DD/MM/YYYY'), 'sin fecha')
        || ' → ' || to_char(nuevo_desde at time zone 'Europe/Madrid', 'DD/MM/YYYY') || ' – ' || to_char(nuevo_hasta at time zone 'Europe/Madrid', 'DD/MM/YYYY')
        || coalesce(' · ' || nullif(p_nota, ''), ''),
      p_admin
    );
  end if;

  perform public.refrescar_bonos(b.user_id);
end;
$$;

revoke all on function public.cambiar_bono(uuid, uuid, timestamptz, timestamptz, text, uuid) from public, anon, authenticated;
grant execute on function public.cambiar_bono(uuid, uuid, timestamptz, timestamptz, text, uuid) to service_role;

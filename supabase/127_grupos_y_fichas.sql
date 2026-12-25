-- Plazas fijas / flexibles / invitados, tarifas de pino y calistenia, alta y edición de tarifas desde la ficha.
-- Pegar entero en Supabase > SQL Editor y pulsar Run (después del 126). Se puede repetir. No borra datos.
-- Lo nuevo está apagado hasta que se rellena: sin plazas fijas/flexibles puestas, se reserva como hasta ahora.

-- 1. Columnas nuevas.
alter table public.tipos_clase
  add column if not exists plazas_fijas_n int check (plazas_fijas_n between 0 and 100),
  add column if not exists plazas_flex_n int check (plazas_flex_n between 0 and 100);
alter table public.sesiones_clase
  add column if not exists plazas_fijas_n int check (plazas_fijas_n between 0 and 100),
  add column if not exists plazas_flex_n int check (plazas_flex_n between 0 and 100);
alter table public.tipos_bono
  add column if not exists disciplina text check (disciplina in ('pino', 'calistenia', 'combinado')),
  add column if not exists modalidad text check (modalidad in ('fijo', 'flexible', 'suelta'));
alter table public.bonos
  add column if not exists grupo text not null default '',
  add column if not exists modalidad text;
alter table public.reservas
  add column if not exists cupo text,
  add column if not exists quitada_por uuid;

-- 2. Cada clase nueva hereda el reparto de plazas de su tipo.
create or replace function public.sesion_hereda_plazas()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.plazas_fijas_n is null and new.plazas_flex_n is null then
    select plazas_fijas_n, plazas_flex_n into new.plazas_fijas_n, new.plazas_flex_n
    from public.tipos_clase where id = new.tipo_id;
  end if;
  return new;
end; $$;
drop trigger if exists sesiones_heredan_plazas on public.sesiones_clase;
create trigger sesiones_heredan_plazas before insert on public.sesiones_clase
  for each row execute function public.sesion_hereda_plazas();

-- 3. El bono copia disciplina y modalidad de su tarifa. Así se puede tener a la vez uno de pino y otro de calistenia.
create or replace function public.bono_hereda_grupo()
returns trigger language plpgsql set search_path = public as $$
begin
  select coalesce(disciplina, ''), modalidad into new.grupo, new.modalidad
  from public.tipos_bono where id = new.tipo_bono_id;
  return new;
end; $$;
drop trigger if exists bonos_heredan_grupo on public.bonos;
create trigger bonos_heredan_grupo before insert or update of tipo_bono_id on public.bonos
  for each row execute function public.bono_hereda_grupo();

drop index if exists public.bonos_un_activo_por_servicio;
create unique index if not exists bonos_un_activo_por_grupo
  on public.bonos (user_id, servicio, grupo) where estado = 'activo';

create or replace function public.activar_siguiente(p_user uuid, p_servicio text)
returns void language plpgsql security definer set search_path = public as $$
declare g record; activo record; siguiente record;
begin
  for g in select distinct grupo from public.bonos where user_id = p_user and servicio = p_servicio and estado = 'en_cola'
  loop
    select * into activo from public.bonos
    where user_id = p_user and servicio = p_servicio and grupo = g.grupo and estado = 'activo' limit 1;
    if found then
      -- Si hay una en espera que caduca antes que la activa, pasa delante.
      if exists (
        select 1 from public.bonos b join public.tipos_bono t on t.id = b.tipo_bono_id
        where b.user_id = p_user and b.servicio = p_servicio and b.grupo = g.grupo and b.estado = 'en_cola'
          and not b.sin_caducidad and b.clases_restantes > 0
          and (b.activo_desde is null or b.activo_desde <= now())
          and (b.caduca_en is null or b.caduca_en > now())
          and (activo.sin_caducidad or (b.caduca_en is not null and activo.caduca_en is not null and b.caduca_en < activo.caduca_en))
          and (not t.requiere_pago or exists (select 1 from public.pagos p where p.bono_id = b.id and p.estado = 'pagado'))
          and not public.cuota_vencida(b.id)
      ) then
        update public.bonos set estado = 'en_cola' where id = activo.id;
        insert into public.movimientos_bono (bono_id, tipo, nota) values (activo.id, 'ajuste', 'En pausa: pasa antes una tarifa que caduca antes');
      else
        continue;
      end if;
    end if;

    select b.* into siguiente from public.bonos b join public.tipos_bono t on t.id = b.tipo_bono_id
    where b.user_id = p_user and b.servicio = p_servicio and b.grupo = g.grupo and b.estado = 'en_cola'
      and b.clases_restantes > 0
      and (b.activo_desde is null or b.activo_desde <= now())
      and (b.caduca_en is null or b.caduca_en > now())
      and (not t.requiere_pago or exists (select 1 from public.pagos p where p.bono_id = b.id and p.estado = 'pagado'))
      and not public.cuota_vencida(b.id)
    order by b.sin_caducidad, b.caduca_en nulls last, b.creado_en
    limit 1;
    if not found then continue; end if;

    update public.bonos
    set estado = 'activo', activo_desde = coalesce(activo_desde, now()),
        caduca_en = case when siguiente.sin_caducidad then null
          else coalesce(caduca_en, now() + make_interval(days => siguiente.validez_dias)) end
    where id = siguiente.id;
    insert into public.movimientos_bono (bono_id, tipo, nota) values (siguiente.id, 'activacion', 'Empieza a contar');
  end loop;
end; $$;

-- 4. Qué clases cubre una tarifa, qué tipo de plaza gasta cada persona y cuántas quedan.
create or replace function public.tarifa_cubre(p_tarifa uuid, p_tipo_clase uuid)
returns boolean language sql stable set search_path = public as $$
  select case when coalesce(cardinality(tb.tipos_clase_permitidos), 0) > 0
    then p_tipo_clase = any (tb.tipos_clase_permitidos)
    else coalesce((select t.publico from public.tipos_clase t where t.id = p_tipo_clase), 'adultos') = 'adultos' end
  from public.tipos_bono tb where tb.id = p_tarifa;
$$;

create or replace function public.cupo_de(p_user uuid, p_sesion uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare s record; t record; m text;
begin
  if exists (select 1 from public.profiles where id = p_user and rol = 'invitado') then return 'invitado'; end if;
  select * into s from public.sesiones_clase where id = p_sesion;
  select * into t from public.tipos_clase where id = s.tipo_id;
  select b.modalidad into m from public.bonos b
  where b.user_id = p_user and b.servicio = t.servicio and b.estado in ('activo', 'en_cola')
    and public.tarifa_cubre(b.tipo_bono_id, t.id)
  order by (b.estado = 'activo') desc, b.caduca_en nulls last limit 1;
  if m = 'fijo' then return 'fija'; end if;
  if m in ('flexible', 'suelta') then return 'flexible'; end if;
  -- Tarifas de antes (sin modalidad): fija si tiene esa hora como plaza fija.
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
  if s.plazas_fijas_n is null or s.plazas_flex_n is null then return total; end if;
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
    tope := s.plazas_flex_n + least(liberadas, s.plazas_fijas_n);
  end if;
  return least(total, tope - usadas);
end; $$;

-- 5. Reservar.
create or replace function public.reservar_clase(p_user uuid, p_sesion uuid, p_admin uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  s record; t record; b record; perfil record;
  nombre_cupo text; ocupadas int; ocupadas_prueba int; nueva uuid; dias_max int; coste int := 1;
  horas_prioridad int := public.ajuste_numero('espera_prioridad_horas', 2);
begin
  select * into s from public.sesiones_clase where id = p_sesion for update;
  if not found then raise exception 'Clase no encontrada'; end if;
  if s.estado <> 'programada' then raise exception 'La clase está cancelada'; end if;
  if s.empieza_en <= now() then raise exception 'La clase ya ha empezado'; end if;
  select * into t from public.tipos_clase where id = s.tipo_id;
  dias_max := coalesce(t.reserva_dias_max, public.ajuste_numero('reserva_dias_max', 14));
  if p_admin is null and s.empieza_en > now() + make_interval(days => dias_max) then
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

  nombre_cupo := case
    when perfil.rol = 'invitado' then 'invitado'
    when b.modalidad = 'fijo' then 'fija'
    when b.modalidad in ('flexible', 'suelta') then 'flexible'
    else public.cupo_de(p_user, p_sesion) end;
  if p_admin is null and public.cupo_libre(p_sesion, nombre_cupo) <= 0 then
    raise exception 'La clase está completa';
  end if;

  update public.bonos set clases_restantes = clases_restantes - coste where id = b.id;
  insert into public.reservas (sesion_id, user_id, bono_id, creditos, cupo)
  values (p_sesion, p_user, b.id, coste, nombre_cupo) returning id into nueva;
  insert into public.movimientos_bono (bono_id, tipo, clases, nota, creado_por)
  values (b.id, 'reserva', -coste, t.nombre || ' · ' || to_char(s.empieza_en at time zone 'Europe/Madrid', 'DD/MM HH24:MI'), p_admin);
  delete from public.lista_espera where sesion_id = p_sesion and user_id = p_user;
  perform public.refrescar_bonos(p_user);
  return nueva;
end; $$;

-- 6. Lista de espera: se puede entrar si ya no queda plaza de su tipo.
create or replace function public.unirse_lista_espera(p_user uuid, p_sesion uuid)
returns int language plpgsql security definer set search_path = public as $$
declare s record; t record; posicion int;
begin
  select * into s from public.sesiones_clase where id = p_sesion for update;
  if not found then raise exception 'Clase no encontrada'; end if;
  if s.estado <> 'programada' then raise exception 'La clase está cancelada'; end if;
  if s.empieza_en <= now() then raise exception 'La clase ya ha empezado'; end if;
  select * into t from public.tipos_clase where id = s.tipo_id;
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

-- 7. Editar una tarifa: cuál es, fechas y créditos que quedan.
create or replace function public.editar_bono(p_bono uuid, p_tipo uuid, p_desde date, p_hasta date, p_clases int, p_admin uuid)
returns void language plpgsql security definer set search_path = public as $$
declare b record; t record; desde timestamptz; hasta timestamptz; quedan int; usadas int;
begin
  select * into b from public.bonos where id = p_bono for update;
  if not found or b.estado = 'anulado' then raise exception 'Esa tarifa ya no existe'; end if;
  select * into t from public.tipos_bono where id = p_tipo;
  if not found then raise exception 'Servicio no válido'; end if;
  desde := coalesce((p_desde::timestamp) at time zone 'Europe/Madrid', b.activo_desde);
  hasta := coalesce(((p_hasta + 1)::timestamp - interval '1 second') at time zone 'Europe/Madrid', b.caduca_en);
  if desde is not null and hasta is not null and hasta <= desde then raise exception 'La fecha de fin tiene que ser posterior a la de inicio'; end if;
  quedan := coalesce(p_clases, b.clases_restantes);
  if quedan < 0 then raise exception 'Los créditos no pueden ser negativos'; end if;
  usadas := greatest(0, b.clases_total - b.clases_restantes);
  update public.bonos
  set tipo_bono_id = t.id, servicio = t.servicio, activo_desde = desde, caduca_en = hasta,
      sin_caducidad = case when hasta is null then sin_caducidad else false end,
      validez_dias = case when desde is null or hasta is null then validez_dias else greatest(1, ceil(extract(epoch from hasta - desde) / 86400)::int) end,
      clases_restantes = quedan, clases_total = greatest(1, usadas + quedan),
      estado = 'en_cola'
  where id = p_bono;
  insert into public.movimientos_bono (bono_id, tipo, nota, creado_por) values (p_bono, 'ajuste', 'Editada desde la ficha', p_admin);
  perform public.refrescar_bonos(b.user_id);
end; $$;

-- 8. Dar una tarifa con sus fechas, pagada o pendiente.
create or replace function public.alta_tarifa(
  p_user uuid, p_tipo uuid, p_desde date, p_hasta date, p_pagado boolean, p_pagado_en date, p_metodo text, p_precio int, p_admin uuid
)
returns uuid language plpgsql security definer set search_path = public as $$
declare t record; nuevo uuid; pago uuid; desde date; hasta date;
begin
  select * into t from public.tipos_bono where id = p_tipo and activo;
  if not found then raise exception 'Servicio no válido'; end if;
  desde := coalesce(p_desde, (now() at time zone 'Europe/Madrid')::date);
  hasta := coalesce(p_hasta, desde + t.validez_dias);
  update public.profiles set rol = 'alumno' where id = p_user and rol in ('invitado', 'exalumno');
  nuevo := public.crear_bono(p_user, p_tipo, coalesce(p_metodo, 'efectivo'), false, '', p_admin, null, p_precio);
  perform public.editar_bono(nuevo, p_tipo, desde, hasta, t.clases, p_admin);
  if p_pagado then
    select id into pago from public.pagos where bono_id = nuevo and estado = 'pendiente' limit 1;
    if pago is not null then
      perform public.cobrar_pago(pago, coalesce((p_pagado_en + time '12:00') at time zone 'Europe/Madrid', now()), coalesce(p_metodo, 'efectivo'), null, null, p_admin);
    end if;
  end if;
  return nuevo;
end; $$;

-- 9. Acceso gratis para una persona invitada (online o créditos de reservas).
update public.tipos_bono set requiere_pago = false where nombre like 'Regalo%';

create or replace function public.dar_regalo(p_user uuid, p_servicio text, p_desde date, p_hasta date, p_clases int, p_admin uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare t record; nuevo uuid; desde timestamptz; hasta timestamptz; n int;
begin
  select * into t from public.tipos_bono where nombre like 'Regalo%' and servicio = p_servicio limit 1;
  if not found then raise exception 'Falta la tarifa de regalo de ese servicio'; end if;
  desde := (coalesce(p_desde, (now() at time zone 'Europe/Madrid')::date)::timestamp) at time zone 'Europe/Madrid';
  hasta := ((coalesce(p_hasta, (now() at time zone 'Europe/Madrid')::date + 30) + 1)::timestamp - interval '1 second') at time zone 'Europe/Madrid';
  if hasta <= desde then raise exception 'La fecha de fin tiene que ser posterior a la de inicio'; end if;
  n := greatest(1, coalesce(p_clases, 1));
  insert into public.bonos (user_id, tipo_bono_id, servicio, clases_total, clases_restantes, validez_dias, nota, activo_desde, caduca_en)
  values (p_user, t.id, p_servicio, n, n, greatest(1, ceil(extract(epoch from hasta - desde) / 86400)::int), 'Regalo', desde, hasta)
  returning id into nuevo;
  insert into public.movimientos_bono (bono_id, tipo, clases, nota, creado_por) values (nuevo, 'alta', n, 'Acceso de invitado/a', p_admin);
  perform public.refrescar_bonos(p_user);
  return nuevo;
end; $$;

revoke all on function public.cupo_de(uuid, uuid), public.cupo_libre(uuid, text), public.tarifa_cubre(uuid, uuid) from public, anon, authenticated;
revoke all on function public.activar_siguiente(uuid, text), public.reservar_clase(uuid, uuid, uuid), public.unirse_lista_espera(uuid, uuid), public.avanzar_espera(uuid) from public, anon, authenticated;
revoke all on function public.editar_bono(uuid, uuid, date, date, int, uuid), public.alta_tarifa(uuid, uuid, date, date, boolean, date, text, int, uuid), public.dar_regalo(uuid, text, date, date, int, uuid) from public, anon, authenticated;
grant execute on function public.cupo_de(uuid, uuid), public.cupo_libre(uuid, text), public.tarifa_cubre(uuid, uuid) to service_role;
grant execute on function public.activar_siguiente(uuid, text), public.reservar_clase(uuid, uuid, uuid), public.unirse_lista_espera(uuid, uuid), public.avanzar_espera(uuid) to service_role;
grant execute on function public.editar_bono(uuid, uuid, date, date, int, uuid), public.alta_tarifa(uuid, uuid, date, date, boolean, date, text, int, uuid), public.dar_regalo(uuid, text, date, date, int, uuid) to service_role;

notify pgrst, 'reload schema';

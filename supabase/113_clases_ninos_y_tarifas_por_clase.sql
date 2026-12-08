-- 113: clases de niños separadas y tarifas que dan acceso solo a algunas clases.
-- Pegar entero en Supabase > SQL Editor > New query y pulsar Run (primero en pruebas, luego en la real).
-- No borra ni cambia datos: todas las clases actuales quedan como «adultos» y todas las tarifas actuales siguen valiendo para todas las clases de adultos.
--  · tipos_clase.publico: 'adultos' (por defecto) o 'ninos'.
--  · tipos_bono.tipos_clase_permitidos: lista de clases a las que da acceso (vacío = todas las de adultos).
--  · reservar_clase: comprueba que la tarifa vale para esa clase («Tu bono no incluye esta clase»).

alter table public.tipos_clase add column if not exists publico text not null default 'adultos';
alter table public.tipos_clase drop constraint if exists tipos_clase_publico_check;
alter table public.tipos_clase add constraint tipos_clase_publico_check check (publico in ('adultos', 'ninos'));

alter table public.tipos_bono add column if not exists tipos_clase_permitidos uuid[];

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
  permitidas uuid[];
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

  -- ¿Este bono vale para esta clase? (Miriam sí puede reservar en nombre de la persona.)
  --  · Bono con clases marcadas: solo vale para esas.
  --  · Bono sin marcar: vale para todas las de adultos, pero no para las de niños.
  if p_admin is null then
    select tb.tipos_clase_permitidos into permitidas
    from public.tipos_bono tb where tb.id = b.tipo_bono_id;
    if permitidas is not null and cardinality(permitidas) > 0 then
      if not (t.id = any (permitidas)) then
        raise exception 'Tu bono no incluye esta clase. Escribe a Miriam si quieres ampliarlo';
      end if;
    elsif coalesce(t.publico, 'adultos') = 'ninos' then
      raise exception 'Tu bono no incluye esta clase. Escribe a Miriam si quieres ampliarlo';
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

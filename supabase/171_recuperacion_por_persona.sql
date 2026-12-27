-- El plazo para recuperar una clase de plaza fija puede ser distinto para cada persona (vacío = el general).
alter table public.profiles add column if not exists recuperacion_dias int check (recuperacion_dias between 0 and 365);

create or replace function public.dias_recuperacion(p_user uuid)
returns int language sql stable security definer set search_path = public as $$
  select coalesce((select recuperacion_dias from public.profiles where id = p_user), public.ajuste_numero('recuperacion_dias', 30));
$$;

create or replace function public.cancelar_reserva(p_user uuid, p_reserva uuid, p_admin uuid default null, p_devolver boolean default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  r record; s record; devolver boolean; devuelta boolean := false; serv text; sin_servicio boolean := false;
  dias int;
begin
  select * into r from public.reservas where id = p_reserva for update;
  if not found then raise exception 'Reserva no encontrada'; end if;
  dias := public.dias_recuperacion(r.user_id);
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
  dias int;
begin
  if p_dias < 0 or p_dias > 60 then raise exception 'Los días de ampliación deben estar entre 0 y 60'; end if;
  select * into s from public.sesiones_clase where id = p_sesion for update;
  if not found then raise exception 'Clase no encontrada'; end if;
  if s.estado = 'cancelada' then raise exception 'La clase ya está cancelada'; end if;
  update public.sesiones_clase set estado = 'cancelada', motivo_cancelacion = nullif(p_motivo, '') where id = p_sesion;
  delete from public.lista_espera where sesion_id = p_sesion;
  for r in select * from public.reservas where sesion_id = p_sesion and estado = 'reservada' order by creado_en for update loop
    dias := public.dias_recuperacion(r.user_id);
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

revoke all on function public.dias_recuperacion(uuid), public.cancelar_reserva(uuid, uuid, uuid, boolean), public.cancelar_clase(uuid, text, int, uuid) from public, anon, authenticated;
grant execute on function public.dias_recuperacion(uuid), public.cancelar_reserva(uuid, uuid, uuid, boolean), public.cancelar_clase(uuid, text, int, uuid) to service_role;
notify pgrst, 'reload schema';

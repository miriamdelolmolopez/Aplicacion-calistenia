-- Tipo de cuenta automático. Ya no se elige a mano:
--   · alumno/a    → tiene una tarifa vigente que no es un regalo;
--   · invitado/a  → tiene acceso pero nunca ha pagado (sin tarifa, o solo con cortesías);
--   · exalumno/a  → fue alumno/a y ahora no tiene nada vigente.
-- Los servicios (grupales, individual, online, talleres) también salen solos de lo que tenga dado de alta.
-- Las administradoras, las coaches, las personas archivadas y las congeladas no se tocan.

create or replace function public.es_bono_gratis(b public.bonos)
returns boolean
language sql
stable
set search_path = public
as $$
  select coalesce(b.nota, '') in ('Tarifa sin cobro', 'Regalo', 'Prueba gratuita')
    or exists (select 1 from public.tipos_bono t where t.id = b.tipo_bono_id and (t.nombre like 'Regalo%' or t.nombre like 'Prueba gratuita%'));
$$;

revoke all on function public.es_bono_gratis(public.bonos) from public, anon, authenticated;

create or replace function public.recalcular_tipo_cuenta(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.profiles;
  de_pago boolean;
  alguno boolean;
  ha_sido boolean;
  nuevo text;
begin
  select * into p from public.profiles where id = p_user;
  if not found or p.rol = 'archivado' or coalesce(p.congelado, false) then
    return;
  end if;

  -- Acceso a los servicios de sus tarifas vigentes (para todo el mundo que tenga alguna).
  insert into public.perfil_servicios (user_id, servicio)
  select distinct b.user_id, b.servicio from public.bonos b
  where b.user_id = p_user
    and (b.estado in ('activo', 'en_cola') or (b.estado = 'agotado' and b.caduca_en > now()))
  on conflict do nothing;

  if p.rol not in ('alumno', 'invitado', 'exalumno') then
    return;
  end if;

  -- Y se quita el de lo que ya no tiene.
  delete from public.perfil_servicios s
  where s.user_id = p_user
    and not exists (
      select 1 from public.bonos b
      where b.user_id = p_user and b.servicio = s.servicio
        and (b.estado in ('activo', 'en_cola') or (b.estado = 'agotado' and b.caduca_en > now()))
    );

  -- Las cortesías, regalos y pruebas gratuitas no cuentan como «de pago».
  select
    count(*) filter (where not public.es_bono_gratis(b)) > 0,
    count(*) > 0
  into de_pago, alguno
  from public.bonos b
  where b.user_id = p_user
    and (b.estado in ('activo', 'en_cola') or (b.estado = 'agotado' and b.caduca_en > now()));

  ha_sido := p.rol = 'exalumno'
    or exists (select 1 from public.pagos where user_id = p_user and estado = 'pagado' and importe_centimos > 0)
    or exists (select 1 from public.bonos b where b.user_id = p_user and b.estado in ('caducado', 'agotado') and not public.es_bono_gratis(b));

  nuevo := case
    when de_pago then 'alumno'
    when alguno then case when p.rol = 'alumno' and ha_sido then 'alumno' else 'invitado' end
    when ha_sido then 'exalumno'
    else 'invitado'
  end;

  if nuevo <> p.rol then
    update public.profiles set rol = nuevo, fue_alumno = fue_alumno or nuevo = 'alumno' where id = p_user;
  end if;
end;
$$;

revoke all on function public.recalcular_tipo_cuenta(uuid) from public, anon, authenticated;
grant execute on function public.recalcular_tipo_cuenta(uuid) to service_role;

-- Se recalcula solo cada vez que cambia una tarifa o un pago. Si algo fallara, nunca bloquea la tarifa ni el pago.
create or replace function public.al_cambiar_tarifa_o_pago()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  quien uuid;
begin
  if tg_op = 'DELETE' then quien := old.user_id; else quien := new.user_id; end if;
  begin
    perform public.recalcular_tipo_cuenta(quien);
  exception when others then
    raise warning 'No se pudo recalcular el tipo de cuenta de %: %', quien, sqlerrm;
  end;
  return null;
end;
$$;

drop trigger if exists bonos_tipo_de_cuenta on public.bonos;
create trigger bonos_tipo_de_cuenta
  after insert or update or delete on public.bonos
  for each row execute function public.al_cambiar_tarifa_o_pago();

drop trigger if exists pagos_tipo_de_cuenta on public.pagos;
create trigger pagos_tipo_de_cuenta
  after insert or update or delete on public.pagos
  for each row execute function public.al_cambiar_tarifa_o_pago();

-- Se pone al día a todas las personas que ya existen.
select public.recalcular_tipo_cuenta(id) from public.profiles where rol in ('alumno', 'invitado', 'exalumno');

notify pgrst, 'reload schema';

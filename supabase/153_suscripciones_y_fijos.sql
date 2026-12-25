-- 153 · Suscripción que se renueva sola y plaza fija sin excepciones.
alter table public.ofertas add column if not exists renueva boolean not null default false;
alter table public.ofertas add column if not exists renueva_en date;
alter table public.ofertas add column if not exists cancelada_en timestamptz;

-- Cada renovación crea la tarifa del mes siguiente con su pago pendiente.
-- Sin parámetro: todas las que ya tocan y no se cobran con Stripe. Con parámetro: esa (Stripe ha cobrado).
create or replace function public.renovar_suscripciones(p_oferta uuid default null)
returns int language plpgsql security definer set search_path = public as $$
declare
  o record; nuevo uuid; forma text; hechas int := 0;
  hoy date := (now() at time zone 'Europe/Madrid')::date;
begin
  for o in select * from public.ofertas
    where estado = 'aceptada' and renueva and cancelada_en is null and cliente_id is not null and renueva_en is not null
      and (case when p_oferta is null then stripe_suscripcion is null and renueva_en <= hoy else id = p_oferta end)
    for update skip locked
  loop
    begin
      select metodo into forma from public.pagos where bono_id = o.bono_id order by creado_en desc limit 1;
      nuevo := public.crear_bono(o.cliente_id, o.tipo_id, coalesce(forma, 'transferencia'), false, 'Suscripción', o.creada_por, null, o.cuota_centimos);
      update public.pagos set vence_en = o.renueva_en where bono_id = nuevo;
      update public.ofertas set renueva_en = (o.renueva_en + interval '1 month')::date, bono_id = nuevo where id = o.id;
      perform public.refrescar_bonos(o.cliente_id);
      hechas := hechas + 1;
    exception when others then
      raise warning 'No se ha podido renovar la suscripción %: %', o.id, sqlerrm;
    end;
  end loop;
  return hechas;
end; $$;
revoke all on function public.renovar_suscripciones(uuid) from public, anon, authenticated;
grant execute on function public.renovar_suscripciones(uuid) to service_role;

-- Quien tiene plaza fija solo puede reservar la suya, sea del servicio que sea.
create or replace function public.reservar_propia(p_user uuid, p_sesion uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  s record; cierre int; libres int; v uuid;
begin
  select * into s from public.sesiones_clase where id = p_sesion for update;
  if not found then raise exception 'Clase no encontrada'; end if;
  if exists (select 1 from public.plazas_fijas where user_id = p_user) and public.cupo_de(p_user, p_sesion) <> 'fija' then
    raise exception 'Tienes plaza fija';
  end if;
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

create or replace function public.espera_sin_plaza_fija() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.plazas_fijas where user_id = new.user_id) and public.cupo_de(new.user_id, new.sesion_id) <> 'fija' then
    raise exception 'Tienes plaza fija';
  end if;
  return new;
end; $$;
notify pgrst, 'reload schema';

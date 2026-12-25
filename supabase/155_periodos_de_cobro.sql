-- 155 · Cobro cada semana, mes, 3, 6 o 12 meses (o a medida), número de pagos y duración de la suscripción.
alter table public.tipos_bono drop constraint if exists tipos_bono_facturacion_check;
alter table public.tipos_bono add constraint tipos_bono_facturacion_check check (facturacion in ('unico','varios','semanal','mensual','trimestral','semestral','anual','manual'));
alter table public.tipos_bono add column if not exists num_pagos int check (num_pagos is null or num_pagos between 2 and 24);
alter table public.ofertas add column if not exists cada int not null default 1 check (cada between 1 and 52);
alter table public.ofertas add column if not exists periodo text not null default 'meses' check (periodo in ('semanas','meses'));
alter table public.ofertas add column if not exists dura_meses int check (dura_meses is null or dura_meses between 1 and 120);

-- La tarifa de una suscripción dura lo que dura su periodo de cobro (con un día de margen).
create or replace function public.ajustar_periodo(p_bono uuid, p_cada int, p_periodo text)
returns void language plpgsql security definer set search_path = public as $$
declare d int;
begin
  d := case when p_periodo = 'semanas' then p_cada * 7 else round(p_cada * 30.5)::int + 1 end;
  update public.bonos set validez_dias = d,
    caduca_en = case when estado = 'activo' and activo_desde is not null then activo_desde + make_interval(days => d) else caduca_en end
  where id = p_bono;
end; $$;

create or replace function public.renovar_suscripciones(p_oferta uuid default null)
returns int language plpgsql security definer set search_path = public as $$
declare
  o record; nuevo uuid; forma text; hechas int := 0;
  hoy date := (now() at time zone 'Europe/Madrid')::date;
begin
  -- Las que tenían duración y ya ha pasado se cierran solas.
  update public.ofertas set cancelada_en = now()
  where estado = 'aceptada' and renueva and cancelada_en is null and dura_meses is not null
    and ((aceptada_en at time zone 'Europe/Madrid')::date + prueba_dias + make_interval(months => dura_meses))::date <= hoy;
  for o in select * from public.ofertas
    where estado = 'aceptada' and renueva and cancelada_en is null and cliente_id is not null and renueva_en is not null
      and (dura_meses is null or renueva_en < ((aceptada_en at time zone 'Europe/Madrid')::date + prueba_dias + make_interval(months => dura_meses))::date)
      and (case when p_oferta is null then stripe_suscripcion is null and renueva_en <= hoy else id = p_oferta end)
    for update skip locked
  loop
    begin
      select metodo into forma from public.pagos where bono_id = o.bono_id order by creado_en desc limit 1;
      nuevo := public.crear_bono(o.cliente_id, o.tipo_id, coalesce(forma, 'transferencia'), false, 'Suscripción', o.creada_por, null, o.cuota_centimos);
      perform public.ajustar_periodo(nuevo, o.cada, o.periodo);
      update public.pagos set vence_en = o.renueva_en where bono_id = nuevo;
      update public.ofertas set renueva_en = (o.renueva_en + case when o.periodo = 'semanas' then make_interval(weeks => o.cada) else make_interval(months => o.cada) end)::date, bono_id = nuevo where id = o.id;
      perform public.refrescar_bonos(o.cliente_id);
      hechas := hechas + 1;
    exception when others then
      raise warning 'No se ha podido renovar la suscripción %: %', o.id, sqlerrm;
    end;
  end loop;
  return hechas;
end; $$;
revoke all on function public.renovar_suscripciones(uuid), public.ajustar_periodo(uuid, int, text) from public, anon, authenticated;
grant execute on function public.renovar_suscripciones(uuid), public.ajustar_periodo(uuid, int, text) to service_role;
notify pgrst, 'reload schema';

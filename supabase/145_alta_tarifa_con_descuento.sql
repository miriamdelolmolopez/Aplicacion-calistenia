-- Al dar de alta una tarifa a una persona se puede aplicar un descuento (guarda precio original, descuento y total).
drop function if exists public.alta_tarifa(uuid, uuid, date, date, boolean, date, text, int, uuid);
create or replace function public.alta_tarifa(
  p_user uuid, p_tipo uuid, p_desde date, p_hasta date, p_pagado boolean, p_pagado_en date, p_metodo text, p_precio int, p_admin uuid, p_descuento uuid default null
)
returns uuid language plpgsql security definer set search_path = public as $$
declare t record; nuevo uuid; pago uuid; desde date; hasta date;
begin
  select * into t from public.tipos_bono where id = p_tipo and activo;
  if not found then raise exception 'Servicio no válido'; end if;
  desde := coalesce(p_desde, (now() at time zone 'Europe/Madrid')::date);
  hasta := coalesce(p_hasta, desde + t.validez_dias);
  update public.profiles set rol = 'alumno' where id = p_user and rol in ('invitado', 'exalumno');
  nuevo := public.crear_bono(p_user, p_tipo, coalesce(p_metodo, 'efectivo'), false, '', p_admin, p_descuento, p_precio);
  perform public.editar_bono(nuevo, p_tipo, desde, hasta, t.clases, p_admin);
  if p_pagado then
    select id into pago from public.pagos where bono_id = nuevo and estado = 'pendiente' limit 1;
    if pago is not null then
      perform public.cobrar_pago(pago, coalesce((p_pagado_en + time '12:00') at time zone 'Europe/Madrid', now()), coalesce(p_metodo, 'efectivo'), null, null, p_admin);
    end if;
  end if;
  return nuevo;
end; $$;
revoke all on function public.alta_tarifa(uuid, uuid, date, date, boolean, date, text, int, uuid, uuid) from public, anon, authenticated;
grant execute on function public.alta_tarifa(uuid, uuid, date, date, boolean, date, text, int, uuid, uuid) to service_role;
notify pgrst, 'reload schema';

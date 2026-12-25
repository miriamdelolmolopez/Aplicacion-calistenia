-- Una reserva anulada (crédito devuelto) puede pasar a cancelada (el crédito cuenta): se le quita el crédito al bono.
create or replace function public.contar_credito_reserva(p_reserva uuid, p_admin uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare r record; b record;
begin
  select * into r from public.reservas where id = p_reserva for update;
  if not found then raise exception 'Reserva no encontrada'; end if;
  if r.estado <> 'cancelada' or not coalesce(r.clase_devuelta, false) then raise exception 'Esa reserva no tiene crédito devuelto'; end if;
  if r.es_prueba or r.bono_id is null then
    update public.reservas set estado = 'cancelada_tarde', clase_devuelta = false where id = r.id;
    return true;
  end if;
  select * into b from public.bonos where id = r.bono_id for update;
  if not found or b.clases_restantes < r.creditos then raise exception 'Ya ha gastado ese crédito en otra clase'; end if;
  update public.bonos set clases_restantes = clases_restantes - r.creditos where id = b.id;
  insert into public.movimientos_bono (bono_id, tipo, clases, nota, creado_por) values (b.id, 'ajuste', -r.creditos, 'El crédito de una reserva anulada pasa a contar', p_admin);
  update public.reservas set estado = 'cancelada_tarde', clase_devuelta = false where id = r.id;
  perform public.refrescar_bonos(b.user_id);
  return true;
end; $$;
revoke all on function public.contar_credito_reserva(uuid, uuid) from public, anon, authenticated;
grant execute on function public.contar_credito_reserva(uuid, uuid) to service_role;
notify pgrst, 'reload schema';

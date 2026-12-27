-- Las plazas de una clase ya no se reparten entre fijas y flexibles. Quien tiene plaza fija queda
-- apuntado al publicar el horario y el resto reserva cualquier hueco libre. Los invitados van dentro
-- de las mismas plazas, con el máximo que se marque en cada clase.
create or replace function public.cupo_libre(p_sesion uuid, p_cupo text)
returns int language plpgsql stable security definer set search_path = public as $$
declare s record; total int; usadas int;
begin
  select * into s from public.sesiones_clase where id = p_sesion;
  select s.plazas - count(*) into total from public.reservas where sesion_id = p_sesion and estado = 'reservada';
  if p_cupo = 'invitado' then
    select count(*) into usadas from public.reservas where sesion_id = p_sesion and estado = 'reservada' and (es_prueba or cupo = 'invitado');
    return least(total, s.plazas_prueba - usadas);
  end if;
  return total;
end; $$;
notify pgrst, 'reload schema';

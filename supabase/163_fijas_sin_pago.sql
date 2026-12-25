-- Las plazas fijas no se apuntan solas si hay un pago de reservas atrasado más de 7 días.
create or replace function public.reservar_fijas()
returns int language plpgsql security definer set search_path = public as $$
declare c record; n int := 0;
begin
  for c in
    select f.user_id, s.id as sesion from public.plazas_fijas f
    join public.sesiones_clase s on s.tipo_id = f.tipo_id and s.estado = 'programada'
      and s.empieza_en > now() and s.empieza_en < now() + interval '14 days'
      and extract(isodow from s.empieza_en at time zone 'Europe/Madrid') = f.dia_semana
      and (s.empieza_en at time zone 'Europe/Madrid')::time = f.hora
    where not exists (select 1 from public.reservas r where r.sesion_id = s.id and r.user_id = f.user_id)
      and not exists (
        select 1 from public.pagos p join public.bonos b on b.id = p.bono_id
        where p.user_id = f.user_id and p.estado = 'pendiente' and b.estado <> 'anulado' and b.servicio <> 'online'
          and coalesce(p.vence_en, (p.creado_en at time zone 'Europe/Madrid')::date) < (now() at time zone 'Europe/Madrid')::date - 7)
    order by s.empieza_en
  loop
    begin
      perform public.reservar_clase(c.user_id, c.sesion, null);
      n := n + 1;
    exception when others then null; -- sin créditos o completa: se deja para la próxima
    end;
  end loop;
  return n;
end; $$;
revoke all on function public.reservar_fijas() from public, anon, authenticated;
grant execute on function public.reservar_fijas() to service_role;
notify pgrst, 'reload schema';

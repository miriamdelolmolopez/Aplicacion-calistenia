-- 156 · Tarifa con reservas y plan online a la vez: la parte online va a la par que la principal. (Va después de 127, 154 y 155.)
create or replace function public.pagado_con_hermano(p_bono uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.bonos b
    join public.bonos h on h.user_id = b.user_id and h.tipo_bono_id = b.tipo_bono_id and h.creado_en = b.creado_en and h.id <> b.id
    join public.pagos p on p.bono_id = h.id and p.estado = 'pagado' and not p.es_matricula
    where b.id = p_bono);
$$;
revoke all on function public.pagado_con_hermano(uuid) from public, anon, authenticated;
grant execute on function public.pagado_con_hermano(uuid) to service_role;

do $do$
begin
  execute replace(pg_get_functiondef('public.activar_siguiente(uuid,text)'::regprocedure),
    $a$p.estado = 'pagado'))$a$, $a$p.estado = 'pagado') or public.pagado_con_hermano(b.id))$a$);
  execute replace(pg_get_functiondef('public.ajustar_periodo(uuid,int,text)'::regprocedure),
    $a$where id = p_bono;$a$, $a$where (user_id, tipo_bono_id, creado_en) = (select user_id, tipo_bono_id, creado_en from public.bonos where id = p_bono);$a$);
  execute replace(pg_get_functiondef('public.aplicar_extras(uuid,int,text,int)'::regprocedure),
    $a$if p_matricula > 0 then$a$, $a$update public.bonos h set estado = 'activo', activo_desde = m.activo_desde, caduca_en = m.caduca_en
  from public.bonos m
  where p_dias > 0 and m.id = p_bono and m.estado = 'activo' and h.id <> m.id and h.user_id = m.user_id and h.tipo_bono_id = m.tipo_bono_id and h.creado_en = m.creado_en and h.servicio = 'online'
    and not exists (select 1 from public.bonos x where x.user_id = h.user_id and x.servicio = 'online' and x.estado = 'activo');
  if p_matricula > 0 then$a$);
end $do$;
notify pgrst, 'reload schema';

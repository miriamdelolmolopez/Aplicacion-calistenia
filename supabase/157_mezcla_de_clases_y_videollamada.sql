-- 157 · Una tarifa puede mezclar clases 1 a 1 y de grupo.
-- Vale para su propio servicio y para los de las clases que la tarifa marca expresamente.
create or replace function public.vale_servicio(p_bono uuid, p_servicio text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.bonos b where b.id = p_bono and (b.servicio = p_servicio or (b.servicio <> 'online' and (
      exists (select 1 from public.tarifa_tipos tt join public.tipos_clase tc on tc.id = tt.tipo_id where tt.tarifa_id = b.tipo_bono_id and tc.servicio = p_servicio)
      or exists (select 1 from public.tarifa_creditos c join public.tipos_clase tc on tc.disciplina_id = c.disciplina_id where c.tarifa_id = b.tipo_bono_id and tc.servicio = p_servicio)))));
$$;
revoke all on function public.vale_servicio(uuid, text) from public, anon, authenticated;
grant execute on function public.vale_servicio(uuid, text) to service_role;

-- Quien recibe una tarifa mezclada queda con los dos servicios.
create or replace function public.bono_da_servicios() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfil_servicios (user_id, servicio)
  select distinct new.user_id, tc.servicio from public.tipos_clase tc
  where new.servicio <> 'online' and (
    exists (select 1 from public.tarifa_tipos tt where tt.tarifa_id = new.tipo_bono_id and tt.tipo_id = tc.id)
    or exists (select 1 from public.tarifa_creditos c where c.tarifa_id = new.tipo_bono_id and c.disciplina_id = tc.disciplina_id))
  on conflict (user_id, servicio) do nothing;
  return new;
end; $$;
drop trigger if exists bonos_dan_servicios on public.bonos;
create trigger bonos_dan_servicios after insert on public.bonos for each row execute function public.bono_da_servicios();

do $do$
declare f text; d text;
begin
  foreach f in array array['public.reservar_clase(uuid,uuid,uuid)', 'public.unirse_lista_espera(uuid,uuid)'] loop
    d := pg_get_functiondef(f::regprocedure);
    d := replace(d, $a$bo.servicio = t.servicio$a$, $a$public.vale_servicio(bo.id, t.servicio)$a$);
    d := replace(d, $a$where user_id = p_user and servicio = t.servicio and estado = 'activo'$a$, $a$where user_id = p_user and public.vale_servicio(id, t.servicio) and estado = 'activo'$a$);
    execute d;
  end loop;
end $do$;
-- El repaso automático de la cuenta no debe quitar el segundo servicio.
do $do$
begin
  execute replace(pg_get_functiondef('public.recalcular_tipo_cuenta(uuid)'::regprocedure),
    $a$b.servicio = s.servicio$a$, $a$public.vale_servicio(b.id, s.servicio)$a$);
end $do$;
notify pgrst, 'reload schema';

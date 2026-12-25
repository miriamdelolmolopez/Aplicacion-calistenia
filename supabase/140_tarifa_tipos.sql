-- A qué tipos de reserva da acceso una tarifa con créditos libres (flexible).
create table if not exists public.tarifa_tipos (
  tarifa_id uuid not null references public.tipos_bono (id) on delete cascade,
  tipo_id uuid not null references public.tipos_clase (id) on delete cascade,
  primary key (tarifa_id, tipo_id)
);
alter table public.tarifa_tipos enable row level security; -- solo el servidor
revoke all on public.tarifa_tipos from public, anon, authenticated;
grant all on public.tarifa_tipos to service_role;

create or replace function public.tarifa_cubre(p_tarifa uuid, p_tipo_clase uuid)
returns boolean language sql stable set search_path = public as $$
  select case when exists (select 1 from public.tarifa_creditos where tarifa_id = p_tarifa) then
      exists (select 1 from public.tarifa_creditos tc join public.tipos_clase t on t.id = p_tipo_clase
              where tc.tarifa_id = p_tarifa and (
                (tc.disciplina_id is null and (not exists (select 1 from public.tarifa_tipos tt where tt.tarifa_id = p_tarifa)
                  or exists (select 1 from public.tarifa_tipos tt where tt.tarifa_id = p_tarifa and tt.tipo_id = p_tipo_clase)))
                or tc.disciplina_id = t.disciplina_id))
    else (select case when coalesce(cardinality(tb.tipos_clase_permitidos), 0) > 0
      then p_tipo_clase = any (tb.tipos_clase_permitidos)
      else coalesce((select t.publico from public.tipos_clase t where t.id = p_tipo_clase), 'adultos') = 'adultos' end
      from public.tipos_bono tb where tb.id = p_tarifa) end;
$$;
revoke all on function public.tarifa_cubre(uuid, uuid) from public, anon, authenticated;
grant execute on function public.tarifa_cubre(uuid, uuid) to service_role;
notify pgrst, 'reload schema';

-- 126 · Descripción de cada servicio, pago con tarjeta (Stripe) y su activación automática.
alter table public.tipos_bono add column if not exists descripcion text;
alter table public.tipos_bono add column if not exists descripcion_en text;
alter table public.tipos_bono add column if not exists pago_online boolean not null default true;
alter table public.pagos add column if not exists stripe_id text;
create unique index if not exists pagos_stripe_unico on public.pagos (stripe_id, bono_id) where stripe_id is not null;

-- Un pago de Stripe activa el bono una sola vez, aunque llegue el aviso dos veces.
create or replace function public.activar_pago_stripe(p_user uuid, p_tipo uuid, p_precio int, p_stripe text)
returns boolean language plpgsql security definer set search_path = public as $$
declare nuevo uuid;
begin
  perform pg_advisory_xact_lock(hashtext(p_stripe));
  if exists (select 1 from public.pagos where stripe_id = p_stripe) then
    return false;
  end if;
  nuevo := public.crear_bono(p_user, p_tipo, 'tarjeta', true, 'Pago online', null, null, p_precio);
  update public.pagos set stripe_id = p_stripe where bono_id = nuevo;
  return true;
end;
$$;
revoke all on function public.activar_pago_stripe(uuid, uuid, int, text) from public, anon, authenticated;
grant execute on function public.activar_pago_stripe(uuid, uuid, int, text) to service_role;
notify pgrst, 'reload schema';

-- 152 · Ofertas a leads (con pago en varias veces), orígenes de los leads y regla de las plazas fijas.
create table if not exists public.leads_origenes (
  id uuid primary key default gen_random_uuid(),
  entrenador_id uuid not null references public.profiles (id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 40),
  color text not null default 'gris',
  orden int not null default 0,
  unique (entrenador_id, nombre)
);
alter table public.leads_origenes enable row level security; -- solo el servidor
revoke all on public.leads_origenes from anon, authenticated;
grant all on public.leads_origenes to service_role;
insert into public.leads_origenes (entrenador_id, nombre, orden)
select entrenador_id, left(destino, 40), (row_number() over (partition by entrenador_id order by min(llegada_en)))::int
from public.leads where destino <> '' group by entrenador_id, left(destino, 40)
on conflict do nothing;

create table if not exists public.ofertas (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id) on delete cascade,
  tipo_id uuid not null references public.tipos_bono (id) on delete cascade,
  cuota_centimos int not null check (cuota_centimos >= 50),
  cuotas int not null check (cuotas between 1 and 24),
  token text not null unique,
  estado text not null default 'enviada' check (estado in ('enviada', 'aceptando', 'aceptada', 'anulada')),
  creada_por uuid references public.profiles (id) on delete set null,
  cliente_id uuid references public.profiles (id) on delete set null,
  bono_id uuid references public.bonos (id) on delete set null,
  stripe_suscripcion text,
  creada_en timestamptz not null default now(),
  caduca_en timestamptz not null default now() + interval '30 days',
  aceptada_en timestamptz
);
alter table public.ofertas enable row level security; -- solo el servidor
revoke all on public.ofertas from anon, authenticated;
grant all on public.ofertas to service_role;

-- La tarifa de una oferta aceptada: un solo bono y tantos pagos pendientes como cuotas, uno al mes.
create or replace function public.crear_plan_cuotas(p_user uuid, p_tipo uuid, p_cuota int, p_cuotas int, p_metodo text, p_admin uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  nuevo uuid;
  hoy date := (now() at time zone 'Europe/Madrid')::date;
begin
  nuevo := public.crear_bono(p_user, p_tipo, p_metodo, false, 'Oferta aceptada', p_admin, null, p_cuota * p_cuotas);
  if p_cuotas > 1 then
    update public.pagos set importe_centimos = p_cuota, importe_original_centimos = p_cuota, cuota_n = 1, cuotas_total = p_cuotas, vence_en = hoy
    where bono_id = nuevo;
    insert into public.pagos (user_id, bono_id, importe_centimos, importe_original_centimos, descuento_centimos, metodo, estado, nota, vence_en, cuota_n, cuotas_total)
    select p_user, nuevo, p_cuota, p_cuota, 0, p_metodo, 'pendiente', 'Oferta aceptada', (hoy + make_interval(months => n - 1))::date, n, p_cuotas
    from generate_series(2, p_cuotas) n;
  end if;
  perform public.refrescar_bonos(p_user);
  return nuevo;
end; $$;
revoke all on function public.crear_plan_cuotas(uuid, uuid, int, int, text, uuid) from public, anon, authenticated;
grant execute on function public.crear_plan_cuotas(uuid, uuid, int, int, text, uuid) to service_role;

-- Quien tiene plaza fija solo puede reservar la suya; a otras clases le apunta el equipo.
create or replace function public.reservar_propia(p_user uuid, p_sesion uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  s record; cierre int; libres int; v uuid;
begin
  select * into s from public.sesiones_clase where id = p_sesion for update;
  if not found then raise exception 'Clase no encontrada'; end if;
  if exists (select 1 from public.plazas_fijas f join public.tipos_clase mia on mia.id = f.tipo_id
             join public.tipos_clase t on t.id = s.tipo_id and t.servicio = mia.servicio
             where f.user_id = p_user)
     and public.cupo_de(p_user, p_sesion) <> 'fija' then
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
revoke all on function public.reservar_propia(uuid, uuid) from public, anon, authenticated;
grant execute on function public.reservar_propia(uuid, uuid) to service_role;
-- Tampoco entra en listas de espera de otras clases (si no, se apuntaría por ahí).
create or replace function public.espera_sin_plaza_fija() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.plazas_fijas f join public.tipos_clase mia on mia.id = f.tipo_id
             join public.sesiones_clase s on s.id = new.sesion_id join public.tipos_clase t on t.id = s.tipo_id and t.servicio = mia.servicio
             where f.user_id = new.user_id)
     and public.cupo_de(new.user_id, new.sesion_id) <> 'fija' then
    raise exception 'Tienes plaza fija';
  end if;
  return new;
end; $$;
drop trigger if exists espera_sin_plaza_fija on public.lista_espera;
create trigger espera_sin_plaza_fija before insert on public.lista_espera for each row execute function public.espera_sin_plaza_fija();
notify pgrst, 'reload schema';

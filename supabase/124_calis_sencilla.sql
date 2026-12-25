-- CalisCoach sencilla: datos sin DNI, tiempos por tipo de clase y lista de espera por turnos.
-- Pegar entero en Supabase > SQL Editor y pulsar Run. Se puede repetir. No borra datos.
-- Todo lo nuevo está apagado hasta que se rellena: la CalisCoach de ahora sigue funcionando igual.

-- 1. El perfil está completo sin DNI (el DNI ya guardado se conserva).
create or replace function public.preparar_perfil()
returns trigger language plpgsql set search_path = public as $$
begin
  new.dni := nullif(upper(regexp_replace(coalesce(new.dni, ''), '\s|-', '', 'g')), '');
  new.actualizado_en := now();
  new.datos_completos := coalesce(trim(new.nombre), '') <> '' and coalesce(trim(new.apellidos), '') <> ''
    and coalesce(trim(new.telefono), '') <> '' and new.fecha_nacimiento is not null
    and coalesce(trim(new.contacto_emergencia_nombre), '') <> '' and coalesce(trim(new.contacto_emergencia_telefono), '') <> '';
  return new;
end; $$;

-- 2. Tiempos por tipo de clase (vacío = como hasta ahora).
alter table public.tipos_clase
  add column if not exists cierre_manana_horas int check (cierre_manana_horas between 0 and 168),
  add column if not exists cierre_tarde_horas int check (cierre_tarde_horas between 0 and 168),
  add column if not exists espera_minutos int check (espera_minutos between 5 and 1440),
  add column if not exists espera_auto boolean not null default false,
  add column if not exists espera_hasta_horas int check (espera_hasta_horas between 0 and 48),
  add column if not exists minimo_horas int check (minimo_horas between 1 and 72);
alter table public.lista_espera add column if not exists ofrecida_hasta timestamptz;

-- Personas fijas: se les reserva sola su hora de cada semana.
create table if not exists public.plazas_fijas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  tipo_id uuid not null references public.tipos_clase (id) on delete cascade,
  dia_semana int not null check (dia_semana between 1 and 7),
  hora time not null,
  unique (user_id, tipo_id, dia_semana, hora)
);
alter table public.plazas_fijas enable row level security; -- solo el servidor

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

-- 3. Pasa el turno de la lista de espera. Devuelve la persona a la que hay que avisar (o nada).
create or replace function public.avanzar_espera(p_sesion uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  s record; t record; e record; libres int;
begin
  select * into s from public.sesiones_clase where id = p_sesion for update;
  if not found or s.estado <> 'programada' then return null; end if;
  select * into t from public.tipos_clase where id = s.tipo_id;
  if not t.espera_auto and t.espera_minutos is null then return null; end if;
  if now() >= s.empieza_en - make_interval(hours => coalesce(t.espera_hasta_horas, 0)) then
    update public.lista_espera set ofrecida_hasta = null where sesion_id = p_sesion;
    return null;
  end if;
  -- Quien dejó pasar su turno sale de la lista.
  delete from public.lista_espera where sesion_id = p_sesion and ofrecida_hasta <= now();
  loop
    select s.plazas - count(*) into libres from public.reservas where sesion_id = p_sesion and estado = 'reservada';
    if libres <= 0 then return null; end if;
    if exists (select 1 from public.lista_espera where sesion_id = p_sesion and ofrecida_hasta > now()) then return null; end if;
    select * into e from public.lista_espera where sesion_id = p_sesion order by creado_en limit 1;
    if not found then return null; end if;
    if t.espera_auto then
      begin
        perform public.reservar_clase(e.user_id, p_sesion, null);
        delete from public.lista_espera where id = e.id;
        return e.user_id;
      exception when others then
        delete from public.lista_espera where id = e.id; -- sin créditos: pasa a la siguiente
      end;
    else
      update public.lista_espera set ofrecida_hasta =
        least(now() + make_interval(mins => t.espera_minutos), s.empieza_en - make_interval(hours => coalesce(t.espera_hasta_horas, 0)))
        where id = e.id;
      return e.user_id;
    end if;
  end loop;
end; $$;

-- 4. Reserva hecha por la propia persona: respeta el cierre y el turno de la lista.
create or replace function public.reservar_propia(p_user uuid, p_sesion uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  s record; t record; cierre int; libres int; v uuid;
begin
  select * into s from public.sesiones_clase where id = p_sesion for update;
  if not found then raise exception 'Clase no encontrada'; end if;
  select * into t from public.tipos_clase where id = s.tipo_id;
  cierre := case when extract(hour from s.empieza_en at time zone 'Europe/Madrid') < 14
    then t.cierre_manana_horas else t.cierre_tarde_horas end;
  if cierre is not null and now() > s.empieza_en - make_interval(hours => cierre)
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

-- 5. Cancela las clases que no llegan al mínimo (solo los tipos que lo tengan puesto). Devuelve las canceladas.
create or replace function public.cancelar_sin_minimo()
returns setof uuid language plpgsql security definer set search_path = public as $$
declare c record;
begin
  for c in
    select s.id from public.sesiones_clase s join public.tipos_clase t on t.id = s.tipo_id
    where s.estado = 'programada' and t.minimo_horas is not null
      and s.empieza_en > now() and s.empieza_en <= now() + make_interval(hours => t.minimo_horas)
      and (select count(*) from public.reservas r where r.sesion_id = s.id and r.estado = 'reservada') < t.minimo_alumnos
  loop
    perform public.cancelar_clase(c.id, 'No se llegó al mínimo', 0, null);
    return next c.id;
  end loop;
end; $$;

revoke all on function public.avanzar_espera(uuid) from public, anon, authenticated;
revoke all on function public.reservar_propia(uuid, uuid) from public, anon, authenticated;
revoke all on function public.cancelar_sin_minimo() from public, anon, authenticated;
grant execute on function public.avanzar_espera(uuid) to service_role;
grant execute on function public.reservar_propia(uuid, uuid) to service_role;
grant execute on function public.cancelar_sin_minimo() to service_role;

notify pgrst, 'reload schema';

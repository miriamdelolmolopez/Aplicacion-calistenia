-- Disciplinas, tarifas con créditos por disciplina y tipos de reserva ligados a una disciplina.
-- Pegar entero en Supabase > SQL Editor y pulsar Run (después del 130). Se puede repetir. No borra datos.
-- Las tarifas y bonos de antes siguen funcionando igual hasta que se les ponen créditos por disciplina.

create table if not exists public.disciplinas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  orden int not null default 0,
  activa boolean not null default true
);
create unique index if not exists disciplinas_nombre on public.disciplinas (lower(nombre));
alter table public.disciplinas enable row level security; -- solo el servidor
revoke all on public.disciplinas from anon, authenticated;
insert into public.disciplinas (nombre, orden) values
  ('Calistenia', 1), ('Pino principiante', 2), ('Pino intermedio', 3), ('Pino general', 4), ('Entrenamiento personal', 5)
on conflict do nothing;

alter table public.tipos_clase add column if not exists disciplina_id uuid references public.disciplinas (id) on delete set null;
update public.tipos_clase t set disciplina_id = d.id from public.disciplinas d
where t.disciplina_id is null and lower(replace(t.nombre, 'principiantes', 'principiante')) = lower(d.nombre);

alter table public.tipos_bono add column if not exists bloque text check (bloque in ('suelta', 'bono'));
update public.tipos_bono set bloque = case when modalidad = 'suelta' or clases = 1 then 'suelta' else 'bono' end
where bloque is null and servicio in ('grupal', 'individual');

-- Créditos que da cada tarifa, por disciplina. Sin disciplina = créditos libres (se eligen al reservar).
create table if not exists public.tarifa_creditos (
  id uuid primary key default gen_random_uuid(),
  tarifa_id uuid not null references public.tipos_bono (id) on delete cascade,
  disciplina_id uuid references public.disciplinas (id) on delete cascade,
  creditos int not null check (creditos > 0)
);
create unique index if not exists tarifa_creditos_unico on public.tarifa_creditos (tarifa_id, coalesce(disciplina_id, '00000000-0000-0000-0000-000000000000'::uuid));
alter table public.tarifa_creditos enable row level security;
revoke all on public.tarifa_creditos from anon, authenticated;

-- Créditos de cada bono vendido, por disciplina (se pueden cambiar persona a persona).
create table if not exists public.bono_creditos (
  id uuid primary key default gen_random_uuid(),
  bono_id uuid not null references public.bonos (id) on delete cascade,
  disciplina_id uuid references public.disciplinas (id) on delete restrict,
  total int not null check (total >= 0)
);
create unique index if not exists bono_creditos_unico on public.bono_creditos (bono_id, coalesce(disciplina_id, '00000000-0000-0000-0000-000000000000'::uuid));
alter table public.bono_creditos enable row level security;
revoke all on public.bono_creditos from anon, authenticated;

alter table public.reservas add column if not exists credito_de text; -- uuid de la disciplina, 'libre' o vacío (bonos de antes)

-- Cuántos créditos quedan en una bolsa: lo que tenía menos lo que gastan sus reservas.
create or replace function public.bono_pool_restantes(p_bono uuid, p_disc uuid)
returns int language sql stable set search_path = public as $$
  select bc.total - coalesce((
    select sum(r.creditos) from public.reservas r
    where r.bono_id = p_bono and r.credito_de = coalesce(p_disc::text, 'libre')
      and (r.estado = 'reservada' or coalesce(r.clase_devuelta, false) = false)
  ), 0)::int
  from public.bono_creditos bc where bc.bono_id = p_bono and bc.disciplina_id is not distinct from p_disc;
$$;

-- ¿Puede este bono pagar una clase de esa disciplina? (Los bonos de antes, sin bolsas, sí.)
create or replace function public.bono_admite(p_bono uuid, p_disc uuid, p_coste int)
returns boolean language sql stable set search_path = public as $$
  select case when not exists (select 1 from public.bono_creditos where bono_id = p_bono) then true
    else coalesce(public.bono_pool_restantes(p_bono, p_disc), 0) >= p_coste and p_disc is not null
      or coalesce(public.bono_pool_restantes(p_bono, null), 0) >= p_coste end;
$$;

create or replace function public.tarifa_cubre(p_tarifa uuid, p_tipo_clase uuid)
returns boolean language sql stable set search_path = public as $$
  select case when exists (select 1 from public.tarifa_creditos where tarifa_id = p_tarifa) then
      exists (select 1 from public.tarifa_creditos tc join public.tipos_clase t on t.id = p_tipo_clase
              where tc.tarifa_id = p_tarifa and (tc.disciplina_id is null or tc.disciplina_id = t.disciplina_id))
    else (select case when coalesce(cardinality(tb.tipos_clase_permitidos), 0) > 0
      then p_tipo_clase = any (tb.tipos_clase_permitidos)
      else coalesce((select t.publico from public.tipos_clase t where t.id = p_tipo_clase), 'adultos') = 'adultos' end
      from public.tipos_bono tb where tb.id = p_tarifa) end;
$$;

-- Al venderse un bono (por cualquier camino) se crean sus bolsas de créditos a partir de la tarifa.
create or replace function public.bono_crea_creditos()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into public.bono_creditos (bono_id, disciplina_id, total)
  select new.id, disciplina_id, creditos from public.tarifa_creditos where tarifa_id = new.tipo_bono_id;
  select coalesce(sum(total), 0) into n from public.bono_creditos where bono_id = new.id;
  if n > 0 then update public.bonos set clases_total = n, clases_restantes = n where id = new.id; end if;
  return new;
end; $$;
drop trigger if exists bonos_creditos_al_crear on public.bonos;
create trigger bonos_creditos_al_crear after insert on public.bonos for each row execute function public.bono_crea_creditos();

-- Cambiar a mano cuántos créditos le quedan a una persona en cada disciplina. p_creditos: {"<disciplina>": n, "libre": n}
create or replace function public.ajustar_creditos(p_bono uuid, p_creditos jsonb, p_admin uuid)
returns void language plpgsql security definer set search_path = public as $$
declare b record; k text; v int; d uuid; usados int; quedan int; suma int;
begin
  select * into b from public.bonos where id = p_bono for update;
  if not found or b.estado = 'anulado' then raise exception 'Esa tarifa ya no existe'; end if;
  for k, v in select key, value::int from jsonb_each_text(p_creditos) loop
    if v < 0 then raise exception 'Los créditos no pueden ser negativos'; end if;
    d := case when k = 'libre' then null else k::uuid end;
    if exists (select 1 from public.bono_creditos where bono_id = p_bono and disciplina_id is not distinct from d) then
      usados := (select bc.total from public.bono_creditos bc where bc.bono_id = p_bono and bc.disciplina_id is not distinct from d) - coalesce(public.bono_pool_restantes(p_bono, d), 0);
      update public.bono_creditos set total = greatest(0, usados) + v where bono_id = p_bono and disciplina_id is not distinct from d;
    else
      insert into public.bono_creditos (bono_id, disciplina_id, total) values (p_bono, d, v);
    end if;
  end loop;
  select coalesce(sum(public.bono_pool_restantes(bono_id, disciplina_id)), 0), coalesce(sum(bc.total), 0) into quedan, suma from public.bono_creditos bc where bono_id = p_bono;
  update public.bonos set clases_restantes = quedan, clases_total = greatest(1, suma), estado = case when estado = 'agotado' and quedan > 0 then 'activo' else estado end where id = p_bono;
  insert into public.movimientos_bono (bono_id, tipo, nota, creado_por) values (p_bono, 'ajuste', 'Créditos cambiados desde la ficha', p_admin);
  perform public.refrescar_bonos(b.user_id);
end; $$;

create or replace function public.reservar_clase(p_user uuid, p_sesion uuid, p_admin uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  s record; t record; b record; perfil record;
  nombre_cupo text; pool text; ocupadas int; ocupadas_prueba int; nueva uuid; dias_max int; coste int := 1;
  horas_prioridad int := public.ajuste_numero('espera_prioridad_horas', 2);
begin
  select * into s from public.sesiones_clase where id = p_sesion for update;
  if not found then raise exception 'Clase no encontrada'; end if;
  if s.estado <> 'programada' then raise exception 'La clase está cancelada'; end if;
  if s.empieza_en <= now() then raise exception 'La clase ya ha empezado'; end if;
  select * into t from public.tipos_clase where id = s.tipo_id;
  dias_max := coalesce(t.reserva_dias_max, public.ajuste_numero('reserva_dias_max', 14));
  if p_admin is null and s.empieza_en > now() + make_interval(days => dias_max) then
    raise exception 'Todavía no se puede reservar esa clase';
  end if;
  select * into perfil from public.profiles where id = p_user;
  if not found or (perfil.rol not in ('alumno', 'invitado') and not (perfil.rol = 'admin' and perfil.tambien_alumno)) then
    raise exception 'Solo los alumnos con bono o los invitados pueden reservar';
  end if;
  if exists (select 1 from public.reservas where sesion_id = p_sesion and user_id = p_user and estado = 'reservada') then
    raise exception 'Ya tienes plaza en esta clase';
  end if;
  select count(*) into ocupadas from public.reservas where sesion_id = p_sesion and estado = 'reservada';
  if ocupadas >= s.plazas then raise exception 'La clase está completa'; end if;
  if p_admin is null
     and exists (select 1 from public.lista_espera where sesion_id = p_sesion)
     and now() < s.empieza_en - make_interval(hours => horas_prioridad)
     and not exists (select 1 from public.lista_espera where sesion_id = p_sesion and user_id = p_user) then
    raise exception 'La plaza está reservada para la lista de espera';
  end if;

  -- Invitado/a sin ningún bono: su clase de prueba.
  if perfil.rol = 'invitado' and not exists (
    select 1 from public.bonos where user_id = p_user and servicio = t.servicio and estado = 'activo'
  ) then
    if t.servicio <> 'grupal' then raise exception 'Esta clase no admite clase de prueba'; end if;
    if not perfil.datos_completos then raise exception 'Completa tus datos para reservar la clase de prueba'; end if;
    if public.prueba_gastada(p_user) then raise exception 'Ya has usado tu clase de prueba'; end if;
    select count(*) into ocupadas_prueba from public.reservas
    where sesion_id = p_sesion and (es_prueba or cupo = 'invitado') and estado = 'reservada';
    if ocupadas_prueba >= least(s.plazas_prueba, s.plazas) then
      raise exception 'No quedan plazas de clase de prueba en esta clase';
    end if;
    insert into public.reservas (sesion_id, user_id, bono_id, es_prueba, cupo)
    values (p_sesion, p_user, null, true, 'invitado') returning id into nueva;
    return nueva;
  end if;

  if p_admin is null and not exists (select 1 from public.perfil_servicios where user_id = p_user and servicio = t.servicio) then
    raise exception 'Ya no tienes este servicio. Escribe a Miriam si quieres volver a reservar';
  end if;

  perform public.refrescar_bonos(p_user);
  coste := greatest(1, coalesce(t.creditos, 1));

  -- De todos sus bonos que valen para esta clase, el que antes caduca.
  -- (Miriam puede apuntar con un bono que no la incluya, si no hay otro.)
  select bo.* into b
  from public.bonos bo join public.tipos_bono tb on tb.id = bo.tipo_bono_id
  where bo.user_id = p_user and bo.servicio = t.servicio
    and (bo.estado = 'activo' or (bo.estado = 'en_cola' and bo.activo_desde is not null and bo.activo_desde <= s.empieza_en
      and bo.caduca_en is not null
      and (not tb.requiere_pago or exists (select 1 from public.pagos p where p.bono_id = bo.id and p.estado = 'pagado'))))
    and (bo.caduca_en is null or bo.caduca_en >= s.empieza_en)
    and bo.clases_restantes >= coste
    and public.bono_admite(bo.id, t.disciplina_id, coste)
    and (p_admin is not null or public.tarifa_cubre(bo.tipo_bono_id, t.id))
  order by public.tarifa_cubre(bo.tipo_bono_id, t.id) desc, (bo.estado = 'activo') desc, bo.caduca_en nulls last, bo.creado_en
  limit 1
  for update of bo;

  if b.id is null then
    if exists (select 1 from public.bonos where user_id = p_user and servicio = t.servicio and estado = 'activo'
               and public.tarifa_cubre(tipo_bono_id, t.id) and caduca_en < s.empieza_en) then
      raise exception 'Tu bono caduca antes de esta clase';
    end if;
    if exists (select 1 from public.bonos where user_id = p_user and servicio = t.servicio and estado = 'activo') then
      raise exception 'Tu bono no incluye esta clase o no te quedan créditos';
    end if;
    raise exception 'No tienes ningún bono activo';
  end if;

  if b.modalidad = 'suelta' and p_admin is null and s.empieza_en > now() + interval '24 hours' then
    raise exception 'Todavía no se puede reservar: la clase suelta se abre 24 horas antes';
  end if;

  nombre_cupo := case
    when perfil.rol = 'invitado' then 'invitado'
    when b.modalidad = 'fijo' then 'fija'
    when b.modalidad in ('flexible', 'suelta') then 'flexible'
    else public.cupo_de(p_user, p_sesion) end;
  if p_admin is null and public.cupo_libre(p_sesion, nombre_cupo) <= 0 then
    raise exception 'La clase está completa';
  end if;

  -- De qué bolsa de créditos sale: la de la disciplina de la clase, y si no, los créditos libres.
  if exists (select 1 from public.bono_creditos where bono_id = b.id) then
    if t.disciplina_id is not null and coalesce(public.bono_pool_restantes(b.id, t.disciplina_id), 0) >= coste then pool := t.disciplina_id::text;
    else pool := 'libre'; end if;
  end if;
  update public.bonos set clases_restantes = clases_restantes - coste where id = b.id;
  insert into public.reservas (sesion_id, user_id, bono_id, creditos, cupo, credito_de)
  values (p_sesion, p_user, b.id, coste, nombre_cupo, pool) returning id into nueva;
  insert into public.movimientos_bono (bono_id, tipo, clases, nota, creado_por)
  values (b.id, 'reserva', -coste, t.nombre || ' · ' || to_char(s.empieza_en at time zone 'Europe/Madrid', 'DD/MM HH24:MI'), p_admin);
  delete from public.lista_espera where sesion_id = p_sesion and user_id = p_user;
  perform public.refrescar_bonos(p_user);
  return nueva;
end; $$;


create or replace function public.editar_bono(p_bono uuid, p_tipo uuid, p_desde date, p_hasta date, p_clases int, p_admin uuid)
returns void language plpgsql security definer set search_path = public as $$
declare b record; t record; desde timestamptz; hasta timestamptz; quedan int; usadas int;
begin
  select * into b from public.bonos where id = p_bono for update;
  if not found or b.estado = 'anulado' then raise exception 'Esa tarifa ya no existe'; end if;
  select * into t from public.tipos_bono where id = p_tipo;
  if not found then raise exception 'Servicio no válido'; end if;
  desde := coalesce((p_desde::timestamp) at time zone 'Europe/Madrid', b.activo_desde);
  hasta := coalesce(((p_hasta + 1)::timestamp - interval '1 second') at time zone 'Europe/Madrid', b.caduca_en);
  if desde is not null and hasta is not null and hasta <= desde then raise exception 'La fecha de fin tiene que ser posterior a la de inicio'; end if;
  if t.id <> b.tipo_bono_id then
    delete from public.bono_creditos where bono_id = p_bono;
    insert into public.bono_creditos (bono_id, disciplina_id, total) select p_bono, disciplina_id, creditos from public.tarifa_creditos where tarifa_id = t.id;
  end if;
  if exists (select 1 from public.bono_creditos where bono_id = p_bono) then
    select coalesce(sum(public.bono_pool_restantes(bono_id, disciplina_id)), 0), coalesce(sum(total), 0) into quedan, usadas from public.bono_creditos where bono_id = p_bono;
    usadas := greatest(0, usadas - quedan);
  else
    quedan := coalesce(p_clases, b.clases_restantes);
    if quedan < 0 then raise exception 'Los créditos no pueden ser negativos'; end if;
    usadas := greatest(0, b.clases_total - b.clases_restantes);
  end if;
  update public.bonos
  set tipo_bono_id = t.id, servicio = t.servicio, activo_desde = desde, caduca_en = hasta,
      sin_caducidad = case when hasta is null then sin_caducidad else false end,
      validez_dias = case when desde is null or hasta is null then validez_dias else greatest(1, ceil(extract(epoch from hasta - desde) / 86400)::int) end,
      clases_restantes = quedan, clases_total = greatest(1, usadas + quedan),
      estado = 'en_cola'
  where id = p_bono;
  insert into public.movimientos_bono (bono_id, tipo, nota, creado_por) values (p_bono, 'ajuste', 'Editada desde la ficha', p_admin);
  perform public.refrescar_bonos(b.user_id);
end; $$;


revoke all on function public.bono_pool_restantes(uuid, uuid), public.bono_admite(uuid, uuid, int), public.ajustar_creditos(uuid, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.bono_pool_restantes(uuid, uuid), public.bono_admite(uuid, uuid, int), public.ajustar_creditos(uuid, jsonb, uuid) to service_role;
revoke all on function public.reservar_clase(uuid, uuid, uuid), public.editar_bono(uuid, uuid, date, date, int, uuid), public.tarifa_cubre(uuid, uuid) from public, anon, authenticated;
grant execute on function public.reservar_clase(uuid, uuid, uuid), public.editar_bono(uuid, uuid, date, date, int, uuid), public.tarifa_cubre(uuid, uuid) to service_role;

notify pgrst, 'reload schema';

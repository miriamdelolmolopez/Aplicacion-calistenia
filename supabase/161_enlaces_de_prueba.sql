-- 161: varios enlaces de prueba, cada uno con su tarifa gratuita. Añade dos tablas y dos funciones; no borra datos.
create table if not exists public.enlaces_prueba (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  descripcion text,
  codigo text not null unique,
  tarifa_id uuid not null references public.tipos_bono (id),
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);
-- El correo es único: cada persona disfruta una sola prueba entre todos los enlaces (aunque borre su cuenta).
create table if not exists public.usos_prueba (
  id uuid primary key default gen_random_uuid(),
  enlace_id uuid not null references public.enlaces_prueba (id),
  user_id uuid references public.profiles (id) on delete set null,
  email text not null unique,
  nombre text,
  creado_en timestamptz not null default now()
);
alter table public.enlaces_prueba enable row level security;
alter table public.usos_prueba enable row level security;
revoke all on public.enlaces_prueba, public.usos_prueba from anon, authenticated;

-- Entrega la tarifa del enlace, todo o nada. Devuelve false si no le corresponde.
create or replace function public.usar_enlace_prueba(p_user uuid, p_codigo text)
returns boolean language plpgsql security definer set search_path = public as $$
declare e record; yo record; correo text; nuevo uuid;
begin
  select en.* into e from public.enlaces_prueba en join public.tipos_bono t on t.id = en.tarifa_id and t.activo and t.precio_centimos = 0
    where en.codigo = upper(p_codigo) and en.activo;
  if not found then return false; end if;
  select * into yo from public.profiles where id = p_user for update;
  if not found or yo.rol <> 'invitado' or exists (select 1 from public.bonos where user_id = p_user) or public.prueba_gastada(p_user) then return false; end if;
  select lower(email) into correo from auth.users where id = p_user;
  if correo is null then return false; end if;
  insert into public.usos_prueba (enlace_id, user_id, email, nombre)
    values (e.id, p_user, correo, nullif(trim(concat_ws(' ', yo.nombre, yo.apellidos)), ''))
    on conflict (email) do nothing;
  if not found then return false; end if;
  nuevo := public.alta_tarifa(p_user, e.tarifa_id, null, null, true, null, 'efectivo', 0, null);
  -- Es gratis: se da como pagada para que quede activa, no deja ningún pago apuntado y la persona sigue siendo invitada.
  delete from public.pagos where bono_id = nuevo and importe_centimos = 0;
  -- Marcada como prueba gratuita: así no cuenta como alumno/a de pago (ver 120).
  update public.bonos set nota = 'Prueba gratuita' where user_id = p_user;
  update public.profiles set rol = 'invitado' where id = p_user;
  perform public.refrescar_bonos(p_user);
  return true;
end; $$;
revoke all on function public.usar_enlace_prueba(uuid, text) from public, anon, authenticated;
grant execute on function public.usar_enlace_prueba(uuid, text) to service_role;

-- Con el registro cerrado, deja pasar a quien llega con el código de un enlace activo.
create or replace function public.bloquear_registro_cerrado()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  abierto text := coalesce((select valor from public.ajustes where clave = 'registro_abierto'), 'true');
  clave_alta text := (select valor from public.claves_internas where clave = 'alta');
begin
  if abierto = 'true' then return new; end if;
  if clave_alta is not null and coalesce(new.raw_user_meta_data ->> 'alta', '') = clave_alta then return new; end if;
  -- Google: lo comprueba la propia app al entrar.
  if new.raw_app_meta_data ->> 'provider' = 'google' then return new; end if;
  if exists (select 1 from public.enlaces_prueba where activo and codigo = upper(coalesce(new.raw_user_meta_data ->> 'codigo', ''))) then return new; end if;
  raise exception 'El registro está cerrado';
end; $$;
-- Quien ya tuvo su prueba por un enlace no tiene además la clase de prueba suelta.
create or replace function public.prueba_gastada(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    exists (select 1 from public.usos_prueba where user_id = p_user) or
    exists (
      select 1
      from public.reservas r
      join public.profiles pr on pr.id = r.user_id
      join public.profiles yo on yo.id = p_user
      where r.es_prueba
        and r.estado in ('reservada', 'cancelada_tarde')
        and (
          r.user_id = p_user
          or (
            length(regexp_replace(coalesce(yo.telefono, ''), '[^0-9]', '', 'g')) >= 9
            and right(regexp_replace(coalesce(pr.telefono, ''), '[^0-9]', '', 'g'), 9)
              = right(regexp_replace(coalesce(yo.telefono, ''), '[^0-9]', '', 'g'), 9)
          )
        )
    )
    or exists (
      select 1
      from public.personas_registradas u
      join public.profiles yo on yo.id = p_user
      where u.bloquea_prueba
        and (
          (coalesce(u.correo, '') <> '' and lower(u.correo) = lower(coalesce(yo.email, '')))
          or (
            length(regexp_replace(coalesce(u.dni, ''), '[^0-9A-Za-z]', '', 'g')) >= 6
            and upper(regexp_replace(u.dni, '[^0-9A-Za-z]', '', 'g')) = upper(regexp_replace(coalesce(yo.dni, ''), '[^0-9A-Za-z]', '', 'g'))
          )
          or (
            length(regexp_replace(coalesce(u.telefono, ''), '[^0-9]', '', 'g')) >= 9
            and right(regexp_replace(u.telefono, '[^0-9]', '', 'g'), 9)
              = right(regexp_replace(coalesce(yo.telefono, ''), '[^0-9]', '', 'g'), 9)
          )
        )
    );
$$;
notify pgrst, 'reload schema';

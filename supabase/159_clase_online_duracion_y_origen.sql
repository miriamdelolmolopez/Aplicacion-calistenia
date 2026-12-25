-- 159: clase online con su enlace, duración propia de cada clase y «¿Cómo me has conocido?».
-- Solo añade columnas y actualiza la función que publica horarios. No borra ni cambia datos.

alter table public.profiles add column if not exists como_conocio text;

alter table public.plantilla_clases add column if not exists duracion_min int check (duracion_min is null or duracion_min between 5 and 600);
alter table public.plantilla_clases add column if not exists online boolean not null default false;

alter table public.sesiones_clase add column if not exists duracion_min int check (duracion_min is null or duracion_min between 5 and 600);
alter table public.sesiones_clase add column if not exists online boolean not null default false;

-- El enlace va en tablas aparte que solo lee el servidor: cada persona ve el de las clases que tiene reservadas.
create table if not exists public.plantilla_enlaces (
  plantilla_clase_id uuid primary key references public.plantilla_clases (id) on delete cascade,
  enlace text not null
);
create table if not exists public.clase_enlaces (
  sesion_id uuid primary key references public.sesiones_clase (id) on delete cascade,
  enlace text not null
);
alter table public.plantilla_enlaces enable row level security;
alter table public.clase_enlaces enable row level security;
revoke all on public.plantilla_enlaces, public.clase_enlaces from anon, authenticated;

create or replace function public.crear_clases_rango(p_plantilla uuid, p_desde date, p_hasta date, p_pasadas boolean default false)
returns int language plpgsql security definer set search_path = public as $$
declare
  creadas int := 0; dia date; fila record; inicio timestamptz; nueva uuid;
begin
  for dia in select generate_series(p_desde, p_hasta, interval '1 day')::date loop
    for fila in
      select c.*, coalesce(c.plazas, t.plazas_max) as plazas_f, coalesce(c.plazas_prueba, t.plazas_prueba) as prueba_f
      from public.plantilla_clases c join public.tipos_clase t on t.id = c.tipo_id
      where c.plantilla_id = p_plantilla and t.activo and c.dia_semana = extract(isodow from dia)
    loop
      inicio := (dia + fila.hora) at time zone 'Europe/Madrid';
      if p_pasadas or inicio > now() then
        insert into public.sesiones_clase (tipo_id, empieza_en, plazas, plazas_prueba, coach_id, ubicacion, reserva_dias_max, apertura_dia, apertura_min, cierre_min, cancelacion_horas,
          espera_activa, espera_auto, espera_minutos, espera_hasta_horas, minimo_personas, minimo_horas, duracion_min, online)
        values (fila.tipo_id, inicio, fila.plazas_f, least(fila.prueba_f, fila.plazas_f), fila.coach_id, fila.ubicacion, fila.reserva_dias_max, fila.apertura_dia, fila.apertura_min, fila.cierre_min, fila.cancelacion_horas,
          fila.espera_activa, fila.espera_auto, fila.espera_minutos, fila.espera_hasta_horas, fila.minimo_personas, fila.minimo_horas, fila.duracion_min, fila.online)
        on conflict (tipo_id, empieza_en) do nothing
        returning id into nueva;
        if nueva is not null then
          creadas := creadas + 1;
          insert into public.clase_enlaces (sesion_id, enlace) select nueva, enlace from public.plantilla_enlaces where plantilla_clase_id = fila.id;
        end if;
      end if;
    end loop;
  end loop;
  return creadas;
end; $$;
revoke all on function public.crear_clases_rango(uuid, date, date, boolean) from public, anon, authenticated;
grant execute on function public.crear_clases_rango(uuid, date, date, boolean) to service_role;
notify pgrst, 'reload schema';

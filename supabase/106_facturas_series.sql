-- Facturas: series propias y numeración correlativa por serie y año.
--   FS-2026-001  factura simplificada (menos de 400 €)
--   F-2026-001   factura (400 € o más)
--   FR-2026-001  factura rectificativa
-- El número se puede cambiar a mano desde la ficha del pago. Los contadores nunca repiten ni se saltan números:
-- la siguiente factura siempre es el número más alto + 1.

alter table public.facturas add column if not exists serie text;
update public.facturas set serie = case when tipo = 'rectificativa' then 'FR' else 'FS' end where serie is null;
alter table public.facturas alter column serie set not null;
alter table public.facturas drop constraint if exists facturas_serie_check;
alter table public.facturas add constraint facturas_serie_check check (serie in ('FS', 'FR', 'F'));

-- Base imponible e IVA tal como se emitieron (en céntimos; negativos en las rectificativas). Si están vacíos, se calculan.
alter table public.facturas add column if not exists base_centimos int;
alter table public.facturas add column if not exists iva_centimos int;
-- Nombre que sale en la factura cuando el de la ficha está incompleto o vacío (si está vacío, sale el nombre de la ficha).
alter table public.facturas add column if not exists cliente_nombre text;
-- Lo que pone la línea de la factura tal como se emitió (precio con IVA, en céntimos). Si están vacíos, se saca del pago.
alter table public.facturas add column if not exists concepto text;
alter table public.facturas add column if not exists cantidad int;
alter table public.facturas add column if not exists precio_centimos int;
alter table public.facturas add column if not exists descuento_porcentaje int;
alter table public.facturas add column if not exists descuento_centimos int;

drop index if exists public.facturas_serie_numero;
create unique index if not exists facturas_numeracion on public.facturas (serie, anio, numero);

-- Último número usado de cada serie y año.
create table if not exists public.facturas_contadores (
  serie text not null,
  anio int not null,
  ultimo int not null default 0,
  primary key (serie, anio)
);
alter table public.facturas_contadores enable row level security;
revoke all on public.facturas_contadores from anon, authenticated;

-- Desde donde sigue la numeración de 2026 (las facturas de la hoja de Miriam llegan hasta FS-2026-082 y FR-2026-010).
insert into public.facturas_contadores (serie, anio, ultimo) values ('FS', 2026, 82), ('FR', 2026, 10), ('F', 2026, 0)
on conflict (serie, anio) do update set ultimo = greatest(public.facturas_contadores.ultimo, excluded.ultimo);

create or replace function public.emitir_factura(p_pago uuid, p_cuando timestamptz default null, p_tipo text default 'normal')
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  cuando timestamptz := coalesce(p_cuando, now());
  ejercicio int := extract(year from (coalesce(p_cuando, now()) at time zone 'Europe/Madrid'))::int;
  importe int;
  la_serie text;
  el_numero int;
begin
  if exists (select 1 from public.facturas where pago_id = p_pago and tipo = p_tipo) then
    return;
  end if;
  select importe_centimos into importe from public.pagos where id = p_pago;
  la_serie := case when p_tipo = 'rectificativa' then 'FR' when coalesce(importe, 0) >= 40000 then 'F' else 'FS' end;
  perform pg_advisory_xact_lock(530001);
  insert into public.facturas_contadores (serie, anio, ultimo) values (la_serie, ejercicio, 0) on conflict do nothing;
  update public.facturas_contadores c
     set ultimo = greatest(c.ultimo, coalesce((select max(f.numero) from public.facturas f where f.serie = la_serie and f.anio = ejercicio), 0)) + 1
   where c.serie = la_serie and c.anio = ejercicio
  returning c.ultimo into el_numero;
  insert into public.facturas (pago_id, anio, numero, emitida_en, tipo, serie)
  values (p_pago, ejercicio, el_numero, cuando, p_tipo, la_serie);
end;
$$;

revoke all on function public.emitir_factura(uuid, timestamptz, text) from public, anon, authenticated;
grant execute on function public.emitir_factura(uuid, timestamptz, text) to service_role;

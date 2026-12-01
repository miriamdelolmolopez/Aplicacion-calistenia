-- Un pago puede ser de varias unidades de la misma tarifa (por ejemplo, 2 bonos pagados de una vez por una oferta).
--  · pagos.unidades: cuántas unidades se pagan (sale en la factura como «unidades»).
--  · bonos.pago_id: los bonos de más (2.º, 3.º…) apuntan al pago con el que se pagaron, por si luego se anula ese pago.

alter table public.pagos add column if not exists unidades int not null default 1;
alter table public.pagos drop constraint if exists pagos_unidades_check;
alter table public.pagos add constraint pagos_unidades_check check (unidades between 1 and 50);

alter table public.bonos add column if not exists pago_id uuid references public.pagos (id) on delete set null;
create index if not exists bonos_pago_id on public.bonos (pago_id) where pago_id is not null;

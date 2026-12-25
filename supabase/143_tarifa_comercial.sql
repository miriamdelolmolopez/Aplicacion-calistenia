-- Datos comerciales de cada tarifa: gratis, moneda, facturación, renovación, prueba gratuita y cargo inicial.
-- No borra nada y se puede repetir.
alter table public.tipos_bono
  add column if not exists gratis boolean not null default false,
  add column if not exists moneda text not null default 'EUR',
  add column if not exists facturacion text not null default 'unico' check (facturacion in ('unico', 'semanal', 'mensual', 'anual', 'manual')),
  add column if not exists facturacion_cada integer check (facturacion_cada is null or facturacion_cada between 1 and 999),
  add column if not exists facturacion_periodo text check (facturacion_periodo is null or facturacion_periodo in ('dias', 'semanas', 'meses', 'anios')),
  add column if not exists renovacion_meses integer check (renovacion_meses is null or renovacion_meses between 1 and 1200),
  add column if not exists prueba_dias integer not null default 0 check (prueba_dias between 0 and 365),
  add column if not exists cargo_inicial_concepto text check (cargo_inicial_concepto is null or char_length(cargo_inicial_concepto) <= 80),
  add column if not exists cargo_inicial_centimos integer check (cargo_inicial_centimos is null or cargo_inicial_centimos >= 0);
notify pgrst, 'reload schema';

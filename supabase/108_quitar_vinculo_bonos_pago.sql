-- Arregla el SQL 107: el vínculo (clave foránea) bonos.pago_id → pagos hacía que la base de datos no supiera por cuál de los dos
-- vínculos entre bonos y pagos leer, y la página de Pagos salía vacía. La columna se queda (guarda el pago de cada bono de más),
-- pero sin ese vínculo.
do $$
declare r record;
begin
  for r in
    select c.conname
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.conrelid = 'public.bonos'::regclass and c.contype = 'f' and a.attname = 'pago_id'
  loop
    execute format('alter table public.bonos drop constraint %I', r.conname);
  end loop;
end $$;

notify pgrst, 'reload schema';

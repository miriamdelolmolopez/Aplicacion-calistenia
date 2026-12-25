-- 160: descripción y «una vez / cada vez que ocurra» en las automatizaciones propias. Solo añade columnas.
alter table public.reglas_automaticas add column if not exists descripcion text;
alter table public.reglas_automaticas add column if not exists cada_vez boolean not null default false;
-- «vigente»: la persona sigue cumpliendo desde la última vez; cuando deja de cumplir, puede volver a saltar.
alter table public.reglas_ejecuciones add column if not exists vigente boolean not null default true;
notify pgrst, 'reload schema';

-- Un miembro puede tener varios roles y la opción «solo sus clientes asignados».
alter table public.equipo_miembros add column if not exists rol_ids uuid[] not null default '{}';
alter table public.equipo_miembros add column if not exists solo_asignados boolean not null default false;
update public.equipo_miembros set rol_ids = array[rol_id] where rol_id is not null and rol_ids = '{}';
notify pgrst, 'reload schema';

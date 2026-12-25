-- Tipo de servicio de cada tipo de reserva: grupal presencial, personal 1-1 presencial, grupal online, personal 1-1 online.
alter table public.tipos_clase
  add column if not exists servicio_tipo text check (servicio_tipo in ('grupal_presencial', 'personal_presencial', 'grupal_online', 'personal_online'));
update public.tipos_clase set servicio_tipo = case when servicio = 'individual' then 'personal_presencial' else 'grupal_presencial' end where servicio_tipo is null;
notify pgrst, 'reload schema';

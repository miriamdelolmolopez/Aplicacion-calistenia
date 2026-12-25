-- Ubicación de cada tipo de reserva (se ve en los detalles de la clase).
alter table public.tipos_clase add column if not exists ubicacion text;

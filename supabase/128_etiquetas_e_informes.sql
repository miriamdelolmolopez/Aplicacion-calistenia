-- Etiquetas libres en los ejercicios y casillas de «avisado/a» en los informes.
-- Pegar entero en Supabase > SQL Editor y pulsar Run (después del 127). Se puede repetir. No borra datos.

create table if not exists public.etiquetas_ejercicio (
  id uuid primary key default gen_random_uuid(),
  nombre text not null
);
create unique index if not exists etiquetas_ejercicio_nombre on public.etiquetas_ejercicio (lower(nombre));
alter table public.etiquetas_ejercicio enable row level security; -- solo el servidor
revoke all on public.etiquetas_ejercicio from anon, authenticated;

alter table public.ejercicios add column if not exists etiquetas text[] not null default '{}';

-- A quién se ha avisado ya (renovaciones y ausencias).
create table if not exists public.avisados (
  user_id uuid not null references public.profiles (id) on delete cascade,
  motivo text not null,
  creado_en timestamptz not null default now(),
  primary key (user_id, motivo)
);
alter table public.avisados enable row level security; -- solo el servidor
revoke all on public.avisados from anon, authenticated;

notify pgrst, 'reload schema';

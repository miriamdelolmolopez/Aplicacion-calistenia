-- 170 · Vídeo propio de un ejercicio dentro de una rutina (si está vacío se usa el del ejercicio).
alter table public.rutina_items add column if not exists video_url text;

-- Al duplicar una rutina (o ponérsela a alguien) el vídeo propio se copia también.
do $x$
declare d text;
begin
  select pg_get_functiondef('public.duplicar_rutina(uuid,uuid,text)'::regprocedure) into d;
  if position('video_url' in d) = 0 then
    execute replace(d, 'series_detalle, alternativas', 'series_detalle, alternativas, video_url');
  end if;
end $x$;

notify pgrst, 'reload schema';

select position('video_url' in pg_get_functiondef('public.duplicar_rutina(uuid,uuid,text)'::regprocedure)) > 0 as listo;

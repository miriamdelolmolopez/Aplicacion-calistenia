-- Reloj cada 5 minutos. SOLO al publicar (la copia de prueba no tiene dirección en internet).
-- Antes de ejecutarlo se cambian TU_DIRECCION (la web publicada) y TU_CLAVE (CRON_SECRET de Vercel). No guardar la clave en Git.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('calis-cada-5-minutos', '*/5 * * * *', $$
  select net.http_get(url := 'https://TU_DIRECCION/api/cron/minuto', headers := jsonb_build_object('Authorization', 'Bearer TU_CLAVE'));
$$);

-- Hace que la app sincronice con Exness cada hora (el plan gratis de Vercel solo permite
-- una vez por día, así que el reloj lo pone Supabase).
-- Pegar y correr en Supabase DESPUÉS de la 066.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'exness-cada-hora',
  '7 * * * *',
  $$
  select net.http_get(
    url := 'https://app-equipo-three.vercel.app/api/exness/sync',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select value from app_secrets where key = 'cron_secret')),
    timeout_milliseconds := 60000
  );
  $$
);

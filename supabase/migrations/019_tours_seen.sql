-- Guarda qué guías de "primera vez" ya vio cada usuario, para que
-- aparezcan una sola vez por cuenta (no por navegador/dispositivo).
-- Ya cubierto por la política existente "profiles: cada uno edita su
-- propio perfil". Pegar y correr en Supabase: Dashboard > SQL Editor >
-- New query.

alter table profiles add column if not exists tours_seen text[] not null default '{}';

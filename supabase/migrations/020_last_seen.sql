-- Última vez en línea de cada usuario, estilo WhatsApp. Ya cubierto por la
-- política existente "profiles: cada uno edita su propio perfil" (cada uno
-- solo actualiza su propio last_seen) y por la de lectura general de
-- profiles (todo el equipo puede ver el de todos).
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

alter table profiles add column if not exists last_seen timestamptz;

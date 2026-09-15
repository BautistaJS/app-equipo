-- Campos de perfil personal: descripción breve e Instagram. Ya cubiertos por
-- la política existente "profiles: cada uno edita su propio perfil".
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

alter table profiles add column if not exists bio text;
alter table profiles add column if not exists instagram text;

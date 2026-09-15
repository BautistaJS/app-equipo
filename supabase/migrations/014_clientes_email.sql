-- Email de cada cliente. Ya cubierto por la política existente
-- "clientes: solo el dueño".
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

alter table clientes add column if not exists email text;

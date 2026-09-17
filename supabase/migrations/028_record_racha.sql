-- Guarda la racha más larga ya festejada de cada uno, para poder avisar
-- (cartel + push) solo la primera vez que alguien supera su propio récord
-- anterior. Cuenta desde que se activó esta función en adelante, no la
-- historia completa de actividad.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

alter table profiles add column if not exists mejor_racha_celebrada int not null default 0;

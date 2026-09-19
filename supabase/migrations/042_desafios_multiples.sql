-- Varios desafíos a la vez: la restricción pasa de "uno por semana" a
-- "uno por tarea y fecha de inicio". La columna semana ahora es la fecha de
-- inicio elegida (el desafío corre 7 días desde ahí).
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

alter table desafios_semanales drop constraint if exists desafios_semanales_owner_id_semana_key;
alter table desafios_semanales drop constraint if exists desafios_semanales_owner_semana_tipo_key;
alter table desafios_semanales add constraint desafios_semanales_owner_semana_tipo_key unique (owner_id, semana, tipo);

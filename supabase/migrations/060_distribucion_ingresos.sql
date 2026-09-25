-- Opción (apagada por defecto, por usuario) para calcular cómo repartir cada
-- ingreso entre áreas (ej. Vida / Patrimonio / Negocio / Gustos). Guarda solo la
-- configuración: lista de {nombre, pct}. null = desactivado.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

alter table user_settings add column if not exists distribucion jsonb;

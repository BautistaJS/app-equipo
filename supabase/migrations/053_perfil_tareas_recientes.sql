-- Para el perfil público: mostrar las últimas tareas que cargó esa persona
-- (Plan de hoy / Desafío semanal). actividad_log tiene RLS "solo el dueño",
-- así que se expone acá con una función igual a perfil_mejor_mes.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

create or replace function perfil_tareas_recientes(target_id uuid, limite int default 8)
returns table(id uuid, tipo text, cantidad int, fecha date, created_at timestamptz)
language sql
security definer
set search_path = public
as $$
  select id, tipo, cantidad, fecha, created_at
  from actividad_log
  where owner_id = target_id
  order by created_at desc
  limit limite;
$$;

grant execute on function perfil_tareas_recientes(uuid, int) to authenticated;

-- Para que un admin pueda revisar si el top 3 del ranking mensual cargó sus
-- tareas de forma pareja o todas juntas de una sentada (ver 054 — "Última
-- actividad" del perfil ya muestra la hora, esto trae los timestamps crudos
-- de cualquier persona para calcular ráfagas sin tener que entrar perfil por
-- perfil). Solo un admin puede llamarla — devuelve vacío si no lo es, mismo
-- patrón que get_all_push_subscriptions (012).
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

create or replace function admin_tareas_mes(target_id uuid, target_month text)
returns table(id uuid, tipo text, cantidad int, created_at timestamptz)
language sql
security definer
set search_path = public
as $$
  select l.id, l.tipo, l.cantidad, l.created_at
  from actividad_log l
  where l.owner_id = target_id
    and to_char(l.created_at, 'YYYY-MM') = target_month
    and exists (select 1 from profiles where id = auth.uid() and is_admin)
  order by l.created_at asc;
$$;

grant execute on function admin_tareas_mes(uuid, text) to authenticated;

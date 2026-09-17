-- Aviso privado desde Admin a uno o varios miembros puntuales (no a todo
-- el equipo). Reutiliza el mismo patrón que send_broadcast/notify_user,
-- pero con una lista de destinatarios elegida a mano.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

create or replace function notify_users(target_ids uuid[], p_titulo text, p_cuerpo text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_nombre text;
  caller_is_admin boolean;
begin
  select nombre, is_admin into caller_nombre, caller_is_admin from profiles where id = auth.uid();
  if not coalesce(caller_is_admin, false) then
    raise exception 'Solo un admin puede enviar avisos privados';
  end if;

  insert into notificaciones (owner_id, tipo, titulo, cuerpo, from_nombre)
  select id, 'admin', p_titulo, p_cuerpo, caller_nombre
  from profiles
  where id = any(target_ids);
end;
$$;

grant execute on function notify_users(uuid[], text, text) to authenticated;

create or replace function get_push_subscriptions_for_targets(target_ids uuid[])
returns table (owner_id uuid, endpoint text, p256dh text, auth text)
language sql
security definer
set search_path = public
as $$
  select ps.owner_id, ps.endpoint, ps.p256dh, ps.auth
  from push_subscriptions ps
  where ps.owner_id = any(target_ids)
    and exists (select 1 from profiles where id = auth.uid() and is_admin);
$$;

grant execute on function get_push_subscriptions_for_targets(uuid[]) to authenticated;

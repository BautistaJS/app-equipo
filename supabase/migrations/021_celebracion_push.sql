-- Notificación + push real (no solo el cartel en vivo) cuando alguien suma
-- un cliente con fecha de hoy. A diferencia de send_broadcast, esto lo
-- puede disparar CUALQUIER usuario logueado (no hace falta ser admin) —
-- son funciones separadas a propósito, para no aflojar el chequeo de
-- admin que ya tiene el broadcast del equipo.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

alter table notificaciones drop constraint if exists notificaciones_tipo_check;
alter table notificaciones add constraint notificaciones_tipo_check
  check (tipo in ('cliente_viejo', 'admin', 'inactividad', 'celebracion'));

create or replace function send_celebration_notification(p_titulo text, p_cuerpo text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_nombre text;
begin
  select nombre into caller_nombre from profiles where id = auth.uid();
  if caller_nombre is null then
    raise exception 'No autenticado';
  end if;

  insert into notificaciones (owner_id, tipo, titulo, cuerpo, from_nombre)
  select id, 'celebracion', p_titulo, p_cuerpo, caller_nombre
  from profiles;
end;
$$;

grant execute on function send_celebration_notification(text, text) to authenticated;

create or replace function get_all_push_subscriptions_public()
returns table (owner_id uuid, endpoint text, p256dh text, auth text)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;

  return query
  select ps.owner_id, ps.endpoint, ps.p256dh, ps.auth
  from push_subscriptions ps;
end;
$$;

grant execute on function get_all_push_subscriptions_public() to authenticated;

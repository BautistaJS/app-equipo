-- Recordatorio automático de clientes viejos, para que funcione aunque
-- nadie abra la app (antes solo se disparaba al entrar al dashboard).
-- El cron (sin sesión de usuario) se autentica pasando un secreto que
-- comparamos contra esta tabla — nunca contra un valor hardcodeado acá,
-- para no versionar el secreto real en git.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

create table if not exists app_secrets (
  key text primary key,
  value text not null
);
alter table app_secrets enable row level security;
-- Sin políticas: ni anon ni authenticated pueden leer esta tabla directo.
-- Solo las funciones SECURITY DEFINER de abajo la consultan.

-- Después de correr esto, actualizá el valor real del secreto (el mismo
-- que vas a poner como CRON_SECRET en Vercel) con:
--   update app_secrets set value = 'TU-SECRETO-ACA' where key = 'cron_secret';
insert into app_secrets (key, value)
values ('cron_secret', 'CAMBIAR-ESTE-VALOR')
on conflict (key) do nothing;

create or replace function scan_clientes_viejos_cron(p_secret text)
returns table(owner_id uuid, titulo text, cuerpo text, cantidad int)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
begin
  select value into v_secret from app_secrets where key = 'cron_secret';
  if v_secret is null or p_secret is distinct from v_secret then
    raise exception 'unauthorized';
  end if;

  return query
  with viejos as (
    select c.id, c.owner_id, c.nombre, c.fecha
    from clientes c
    where c.calificado = false
      and c.fecha is not null
      and c.fecha < (current_date - interval '45 days')::date
  ),
  nuevos as (
    insert into notificaciones as ntf (owner_id, tipo, titulo, cuerpo, cliente_id)
    select v.owner_id, 'cliente_viejo', 'Cliente sin calificar hace tiempo',
      v.nombre || ' sigue sin calificar desde ' || to_char(v.fecha, 'DD/MM/YYYY') || ' — hace más de 45 días.',
      v.id
    from viejos v
    where not exists (
      select 1 from notificaciones n where n.cliente_id = v.id and n.tipo = 'cliente_viejo'
    )
    returning ntf.owner_id, ntf.cliente_id
  ),
  agg as (
    select n.owner_id as agg_owner_id, count(*) as cantidad, string_agg(v.nombre, ', ' order by v.nombre) as nombres
    from nuevos n
    join viejos v on v.id = n.cliente_id
    group by n.owner_id
  )
  select
    agg.agg_owner_id,
    case when agg.cantidad = 1 then '1 cliente sin calificar hace tiempo'
         else agg.cantidad || ' clientes sin calificar hace tiempo' end,
    agg.nombres || case when agg.cantidad = 1 then ' sigue' else ' siguen' end
      || ' sin calificar hace más de 45 días.',
    agg.cantidad::int
  from agg;
end;
$$;

revoke all on function scan_clientes_viejos_cron(text) from public;
grant execute on function scan_clientes_viejos_cron(text) to anon, authenticated;

create or replace function get_push_subscriptions_for_cron(p_secret text, p_owner_ids uuid[])
returns table(owner_id uuid, endpoint text, p256dh text, auth text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
begin
  select value into v_secret from app_secrets where key = 'cron_secret';
  if v_secret is null or p_secret is distinct from v_secret then
    raise exception 'unauthorized';
  end if;

  return query
  select ps.owner_id, ps.endpoint, ps.p256dh, ps.auth
  from push_subscriptions ps
  where ps.owner_id = any(p_owner_ids);
end;
$$;

revoke all on function get_push_subscriptions_for_cron(text, uuid[]) from public;
grant execute on function get_push_subscriptions_for_cron(text, uuid[]) to anon, authenticated;

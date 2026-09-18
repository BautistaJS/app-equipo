-- Marcar un cliente como "inactivo" (sin calificar, pero no es un pendiente
-- real) para que no dispare los avisos automáticos de seguimiento / cliente
-- viejo.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

alter table clientes add column if not exists inactivo boolean not null default false;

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
      and c.inactivo = false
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
    'Cliente sin calificar hace tiempo'::text,
    case
      when agg.cantidad = 1 then agg.nombres || ' sigue sin calificar hace más de 45 días.'
      else agg.cantidad || ' clientes siguen sin calificar hace más de 45 días: ' || agg.nombres
    end,
    agg.cantidad::int
  from agg;
end;
$$;

create or replace function scan_seguimiento_cliente_cron(p_secret text)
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
  with pendientes as (
    select c.id, c.owner_id, c.nombre, c.fecha
    from clientes c
    where c.calificado = false
      and c.inactivo = false
      and c.fecha is not null
      and c.fecha < (current_date - interval '15 days')::date
      and c.fecha >= (current_date - interval '45 days')::date
  ),
  nuevos as (
    insert into notificaciones as ntf (owner_id, tipo, titulo, cuerpo, cliente_id)
    select p.owner_id, 'seguimiento_cliente', 'Hacele seguimiento a un cliente',
      p.nombre || ' todavía no calificó desde ' || to_char(p.fecha, 'DD/MM/YYYY') || ' — capaz vale la pena escribirle.',
      p.id
    from pendientes p
    where not exists (
      select 1 from notificaciones n where n.cliente_id = p.id and n.tipo = 'seguimiento_cliente'
    )
    returning ntf.owner_id, ntf.cliente_id
  ),
  agg as (
    select n.owner_id as agg_owner_id, count(*) as cantidad, string_agg(p.nombre, ', ' order by p.nombre) as nombres
    from nuevos n
    join pendientes p on p.id = n.cliente_id
    group by n.owner_id
  )
  select
    agg.agg_owner_id,
    'Hacele seguimiento a un cliente'::text,
    case
      when agg.cantidad = 1 then agg.nombres || ' todavía no calificó hace más de 15 días — capaz vale la pena escribirle.'
      else agg.cantidad || ' clientes todavía no calificaron hace más de 15 días: ' || agg.nombres
    end,
    agg.cantidad::int
  from agg;
end;
$$;

-- Aviso de clientes que dejaron de operar: usa la última operación que trae la API
-- de Exness (migración 039). Solo clientes cargados en los últimos 3 meses (para no
-- generar un montón de alertas), con más de 14 días sin operar, y a lo sumo un
-- aviso por cliente cada 30 días.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query > Run.

alter table notificaciones drop constraint if exists notificaciones_tipo_check;
alter table notificaciones add constraint notificaciones_tipo_check
  check (tipo in ('cliente_viejo', 'admin', 'inactividad', 'celebracion', 'racha_riesgo', 'seguimiento_cliente', 'resumen_diario', 'aplauso', 'pulso_diario', 'ranking_podio', 'cliente_enfriado'));

create or replace function scan_clientes_enfriados_cron(p_secret text)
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
  with enfriados as (
    select c.id, c.owner_id, c.nombre, c.exness_ultima_operacion as ultima
    from clientes c
    where c.inactivo = false
      and coalesce(c.fecha, c.created_at::date) >= (current_date - interval '3 months')::date
      and c.exness_ultima_operacion is not null
      and c.exness_ultima_operacion < current_date - 14
      -- datos de Exness frescos (la sincronización corre todos los días)
      and c.exness_sync_at >= now() - interval '2 days'
  ),
  nuevos as (
    insert into notificaciones as ntf (owner_id, tipo, titulo, cuerpo, cliente_id)
    select e.owner_id, 'cliente_enfriado', 'Un cliente dejó de operar',
      e.nombre || ' no opera desde ' || to_char(e.ultima, 'DD/MM/YYYY') || ' (hace ' || (current_date - e.ultima) || ' días) — escribile antes de que se enfríe del todo.',
      e.id
    from enfriados e
    where not exists (
      select 1 from notificaciones n
      where n.cliente_id = e.id and n.tipo = 'cliente_enfriado' and n.created_at >= now() - interval '30 days'
    )
    returning ntf.owner_id, ntf.cliente_id
  ),
  agg as (
    select n.owner_id as agg_owner_id, count(*) as cantidad, string_agg(e.nombre, ', ' order by e.nombre) as nombres
    from nuevos n
    join enfriados e on e.id = n.cliente_id
    group by n.owner_id
  )
  select
    agg.agg_owner_id,
    'Un cliente dejó de operar'::text,
    case
      when agg.cantidad = 1 then agg.nombres || ' lleva más de 14 días sin operar — escribile.'
      else agg.cantidad || ' clientes llevan más de 14 días sin operar: ' || agg.nombres
    end,
    agg.cantidad::int
  from agg;
end;
$$;

revoke all on function scan_clientes_enfriados_cron(text) from public;
grant execute on function scan_clientes_enfriados_cron(text) to anon, authenticated;

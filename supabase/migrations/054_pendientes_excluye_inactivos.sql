-- Un cliente marcado como inactivo no debería seguir contando como "pendiente
-- de calificar" en ningún lado — los avisos automáticos (cron) ya lo excluían
-- desde la 038, pero el conteo de "Pendientes" de la tabla de Equipo (columna
-- por persona, propia y de cada miembro del equipo) todavía no.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

drop function if exists team_commission_summary(text);

create function team_commission_summary(target_month text)
returns table (
  member_id uuid,
  nombre text,
  depth int,
  referred_by uuid,
  qualified_count int,
  clientes_pendientes int,
  own_commission_sum numeric,
  rate numeric,
  monto numeric
)
language sql
security definer
set search_path = public
as $$
  with recursive downline as (
    select id, nombre, referred_by, 1 as depth
    from profiles
    where referred_by = auth.uid()
    union all
    select p.id, p.nombre, p.referred_by, d.depth + 1
    from profiles p
    join downline d on p.referred_by = d.id
  ),
  rates as (
    select coalesce(comision_indirecta, '{}'::jsonb) as r from settings where id = 1
  )
  select
    d.id as member_id,
    d.nombre,
    d.depth,
    d.referred_by,
    count(c.id) filter (
      where c.calificado and c.mes_calificacion = target_month
    )::int as qualified_count,
    count(c.id) filter (where not c.calificado and not c.inactivo)::int as clientes_pendientes,
    coalesce(sum(c.comision) filter (
      where c.calificado and c.mes_calificacion = target_month
    ), 0) as own_commission_sum,
    coalesce((select (r ->> d.depth::text)::numeric from rates), 0) as rate,
    count(c.id) filter (
      where c.calificado and c.mes_calificacion = target_month
    )::int * coalesce((select (r ->> d.depth::text)::numeric from rates), 0) as monto
  from downline d
  left join clientes c on c.owner_id = d.id
  group by d.id, d.nombre, d.depth, d.referred_by
  order by d.depth, d.nombre;
$$;

grant execute on function team_commission_summary(text) to authenticated;

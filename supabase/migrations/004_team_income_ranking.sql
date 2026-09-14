-- Ranking de ingresos por integrante del equipo (vos + tu red), para el mes
-- que se pida. Cada fila que devuelve muestra a quién pertenece (nombre),
-- para poder compararse dentro del equipo sin exponer gastos personales.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

create or replace function team_income_ranking(target_month text)
returns table (
  member_id uuid,
  nombre text,
  depth int,
  spread numeric,
  cpa numeric,
  total numeric
)
language sql
security definer
set search_path = public
as $$
  with recursive downline as (
    select id, nombre, referred_by, 0 as depth
    from profiles
    where id = auth.uid()
    union all
    select p.id, p.nombre, p.referred_by, d.depth + 1
    from profiles p
    join downline d on p.referred_by = d.id
  )
  select
    d.id as member_id,
    d.nombre,
    d.depth,
    coalesce(sum(i.monto_ars) filter (where i.tipo = 'spread'), 0) as spread,
    coalesce(sum(i.monto_ars) filter (where i.tipo = 'cpa'), 0) as cpa,
    coalesce(sum(i.monto_ars), 0) as total
  from downline d
  left join ingresos i on i.owner_id = d.id and i.mes = target_month
  group by d.id, d.nombre, d.depth
  order by total desc;
$$;

grant execute on function team_income_ranking(text) to authenticated;

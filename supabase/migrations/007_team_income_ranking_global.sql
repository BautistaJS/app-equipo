-- El "Ranking del equipo" tenía que ser general (todo el equipo, para que
-- cada uno se vea a sí mismo y a todos los demás), pero estaba armado como
-- "vos + tu red hacia abajo" — así alguien sin descendencia (ej. una cuenta
-- recién afiliada) solo se veía a sí misma, sin ver a quien lo invitó ni al
-- resto del equipo. Se cambia para recorrer desde la raíz del árbol (el
-- líder, sin referred_by) hacia abajo, cubriendo a todos.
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
  with recursive equipo as (
    select id, nombre, referred_by, 0 as depth
    from profiles
    where referred_by is null
    union all
    select p.id, p.nombre, p.referred_by, e.depth + 1
    from profiles p
    join equipo e on p.referred_by = e.id
  )
  select
    e.id as member_id,
    e.nombre,
    e.depth,
    coalesce(sum(i.monto_ars) filter (where i.tipo = 'spread'), 0) as spread,
    coalesce(sum(i.monto_ars) filter (where i.tipo = 'cpa'), 0) as cpa,
    coalesce(sum(i.monto_ars), 0) as total
  from equipo e
  left join ingresos i on i.owner_id = e.id and i.mes = target_month
  group by e.id, e.nombre, e.depth
  order by total desc;
$$;

grant execute on function team_income_ranking(text) to authenticated;

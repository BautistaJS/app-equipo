-- Puntos de todo el equipo (no solo los propios) para el ranking en
-- Equipo. Misma fórmula que se usa en Perfil: calificados x10 + días
-- activos x2 + invitados aportados x3 + insignias x25.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

create or replace function team_puntos()
returns table(member_id uuid, nombre text, avatar_url text, puntos int)
language sql
security definer
set search_path = public
as $$
  with recursive equipo as (
    select id, nombre, avatar_url, referred_by, 0 as depth
    from profiles
    where referred_by is null
    union all
    select p.id, p.nombre, p.avatar_url, p.referred_by, e.depth + 1
    from profiles p
    join equipo e on p.referred_by = e.id
  ),
  calificados as (
    select owner_id, count(*) as n from clientes where calificado = true group by owner_id
  ),
  dias_activos as (
    select owner_id, count(distinct d) as n from (
      select owner_id, created_at::date as d from clientes
      union
      select owner_id, created_at::date as d from finanzas
      union
      select owner_id, created_at::date as d from ingresos
      union
      select owner_id, created_at::date as d from invitados_presentacion
    ) x group by owner_id
  ),
  invitados as (
    select owner_id, coalesce(sum(cantidad), 0) as n from invitados_presentacion group by owner_id
  )
  select
    e.id as member_id,
    e.nombre,
    e.avatar_url,
    (
      coalesce(c.n, 0) * 10
      + coalesce(d.n, 0) * 2
      + coalesce(i.n, 0) * 3
      + coalesce(array_length(p.badges_unlocked, 1), 0) * 25
    )::int as puntos
  from equipo e
  join profiles p on p.id = e.id
  left join calificados c on c.owner_id = e.id
  left join dias_activos d on d.owner_id = e.id
  left join invitados i on i.owner_id = e.id
  order by puntos desc, e.nombre;
$$;

grant execute on function team_puntos() to authenticated;

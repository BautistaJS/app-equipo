-- Reglas nuevas de puntos: multiplicador permanente por tu MEJOR racha
-- (no la racha activa — así los puntos nunca bajan, ni siquiera si se
-- corta la racha) + bono por "día combo" (cargaste más de un tipo de
-- dato el mismo día). team_puntos() ahora devuelve el desglose completo,
-- no solo el total, para poder mostrarlo detallado en Perfil.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

drop function if exists team_puntos();

create or replace function team_puntos()
returns table(
  member_id uuid,
  nombre text,
  avatar_url text,
  calificados int,
  dias_activos int,
  dias_combo int,
  invitados int,
  insignias int,
  multiplicador numeric,
  puntos int
)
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
  actividad_dias as (
    select distinct owner_id, d from (
      select owner_id, created_at::date as d from clientes
      union
      select owner_id, created_at::date as d from finanzas
      union
      select owner_id, created_at::date as d from ingresos
      union
      select owner_id, created_at::date as d from invitados_presentacion
    ) x
  ),
  dias_count as (
    select owner_id, count(*) as n from actividad_dias group by owner_id
  ),
  rachas_islas as (
    select owner_id, d, d - (row_number() over (partition by owner_id order by d))::int * interval '1 day' as grp
    from actividad_dias
  ),
  racha_lengths as (
    select owner_id, grp, count(*) as len from rachas_islas group by owner_id, grp
  ),
  mejor_racha as (
    select owner_id, max(len) as mejor from racha_lengths group by owner_id
  ),
  cat_por_dia as (
    select owner_id, d, count(distinct cat) as categorias
    from (
      select owner_id, created_at::date as d, 'cliente' as cat from clientes
      union all
      select owner_id, created_at::date as d, 'finanza' as cat from finanzas
      union all
      select owner_id, created_at::date as d, 'ingreso' as cat from ingresos
      union all
      select owner_id, created_at::date as d, 'invitado' as cat from invitados_presentacion
    ) x
    group by owner_id, d
  ),
  combos as (
    select owner_id, count(*) as n from cat_por_dia where categorias >= 2 group by owner_id
  ),
  invitados as (
    select owner_id, coalesce(sum(cantidad), 0) as n from invitados_presentacion group by owner_id
  )
  select
    e.id as member_id,
    e.nombre,
    e.avatar_url,
    coalesce(c.n, 0)::int as calificados,
    coalesce(d.n, 0)::int as dias_activos,
    coalesce(cb.n, 0)::int as dias_combo,
    coalesce(i.n, 0)::int as invitados,
    coalesce(array_length(p.badges_unlocked, 1), 0)::int as insignias,
    (case when coalesce(mr.mejor, 0) >= 30 then 2.0 when coalesce(mr.mejor, 0) >= 7 then 1.5 else 1.0 end) as multiplicador,
    (
      coalesce(c.n, 0) * 10
      + coalesce(d.n, 0) * 2 * (case when coalesce(mr.mejor, 0) >= 30 then 2 when coalesce(mr.mejor, 0) >= 7 then 1.5 else 1 end)
      + coalesce(cb.n, 0) * 5
      + coalesce(i.n, 0) * 3
      + coalesce(array_length(p.badges_unlocked, 1), 0) * 25
    )::int as puntos
  from equipo e
  join profiles p on p.id = e.id
  left join calificados c on c.owner_id = e.id
  left join dias_count d on d.owner_id = e.id
  left join mejor_racha mr on mr.owner_id = e.id
  left join combos cb on cb.owner_id = e.id
  left join invitados i on i.owner_id = e.id
  order by puntos desc, e.nombre;
$$;

grant execute on function team_puntos() to authenticated;

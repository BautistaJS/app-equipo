-- Suma +15 por cada cliente NUEVO cargado este mes (antes solo sumaba indirecto,
-- vía "día activo" — cargar un cliente es de lo más importante que hay y faltaba
-- como fuente propia). Mismo conteo que ya se usaba para revisar la meta personal
-- de afiliaciones, ahora también expuesto como columna y sumado al total.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

drop function if exists team_puntos_mes(text);

create or replace function team_puntos_mes(target_month text)
returns table(
  member_id uuid,
  nombre text,
  avatar_url text,
  calificados int,
  clientes_nuevos int,
  dias_activos int,
  dias_combo int,
  invitados int,
  tareas int,
  aportes_metas int,
  metas_cumplidas int,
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
    select owner_id, count(*) as n
    from clientes
    where calificado = true and mes_calificacion = target_month
    group by owner_id
  ),
  actividad_dias_mes as (
    select distinct owner_id, d from (
      select owner_id, created_at::date as d from clientes where to_char(created_at, 'YYYY-MM') = target_month
      union
      select owner_id, created_at::date as d from finanzas where to_char(created_at, 'YYYY-MM') = target_month
      union
      select owner_id, created_at::date as d from ingresos where to_char(created_at, 'YYYY-MM') = target_month
      union
      select owner_id, created_at::date as d from invitados_presentacion where to_char(created_at, 'YYYY-MM') = target_month
      union
      select owner_id, fecha as d from actividad_log where to_char(fecha, 'YYYY-MM') = target_month
      union
      select owner_id, fecha as d from conexiones_diarias where to_char(fecha, 'YYYY-MM') = target_month
    ) x
  ),
  dias_count as (
    select owner_id, count(*) as n from actividad_dias_mes group by owner_id
  ),
  -- Mejor racha de SIEMPRE (no solo del mes), para el multiplicador.
  actividad_dias_total as (
    select distinct owner_id, d from (
      select owner_id, created_at::date as d from clientes
      union
      select owner_id, created_at::date as d from finanzas
      union
      select owner_id, created_at::date as d from ingresos
      union
      select owner_id, created_at::date as d from invitados_presentacion
      union
      select owner_id, fecha as d from actividad_log
      union
      select owner_id, fecha as d from conexiones_diarias
    ) x
  ),
  rachas_islas as (
    select owner_id, d, d - (row_number() over (partition by owner_id order by d))::int * interval '1 day' as grp
    from actividad_dias_total
  ),
  racha_lengths as (
    select owner_id, grp, count(*) as len from rachas_islas group by owner_id, grp
  ),
  mejor_racha as (
    select owner_id, max(len) as mejor from racha_lengths group by owner_id
  ),
  cat_por_dia_mes as (
    select owner_id, d, count(distinct cat) as categorias
    from (
      select owner_id, created_at::date as d, 'cliente' as cat from clientes where to_char(created_at, 'YYYY-MM') = target_month
      union all
      select owner_id, created_at::date as d, 'finanza' as cat from finanzas where to_char(created_at, 'YYYY-MM') = target_month
      union all
      select owner_id, created_at::date as d, 'ingreso' as cat from ingresos where to_char(created_at, 'YYYY-MM') = target_month
      union all
      select owner_id, created_at::date as d, 'invitado' as cat from invitados_presentacion where to_char(created_at, 'YYYY-MM') = target_month
    ) x
    group by owner_id, d
  ),
  combos as (
    select owner_id, count(*) as n from cat_por_dia_mes where categorias >= 2 group by owner_id
  ),
  invitados as (
    select owner_id, coalesce(sum(cantidad), 0) as n from invitados_presentacion where mes = target_month group by owner_id
  ),
  -- Tareas del Plan de hoy / Desafío semanal (actividad_log), por unidad.
  tareas as (
    select owner_id, coalesce(sum(cantidad), 0) as n
    from actividad_log
    where to_char(fecha, 'YYYY-MM') = target_month
    group by owner_id
  ),
  -- Aportes a metas puntuales, por unidad.
  aportes as (
    select owner_id, coalesce(sum(cantidad), 0) as n
    from metas_puntuales_aportes
    where to_char(created_at, 'YYYY-MM') = target_month
    group by owner_id
  ),
  -- Metas personales del mes (afiliaciones y/o USD): +50 cada una si se cumplió.
  afiliaciones_mes as (
    select owner_id, count(*) as n
    from clientes
    where fecha is not null and to_char(fecha, 'YYYY-MM') = target_month
    group by owner_id
  ),
  ingreso_mes_usd as (
    select i.owner_id, sum(i.monto_ars) / nullif(us.usd_rate, 0) as total_usd
    from ingresos i
    join user_settings us on us.owner_id = i.owner_id
    where i.mes = target_month
    group by i.owner_id, us.usd_rate
  ),
  metas_cumplidas as (
    select
      mp.owner_id,
      (case when coalesce(a.n, 0) >= mp.objetivo then 1 else 0 end)
      + (case when mp.objetivo_usd is not null and coalesce(iu.total_usd, 0) >= mp.objetivo_usd then 1 else 0 end) as n
    from metas_personales mp
    left join afiliaciones_mes a on a.owner_id = mp.owner_id
    left join ingreso_mes_usd iu on iu.owner_id = mp.owner_id
    where mp.mes = target_month
  )
  select
    e.id as member_id,
    e.nombre,
    e.avatar_url,
    coalesce(c.n, 0)::int as calificados,
    coalesce(af.n, 0)::int as clientes_nuevos,
    coalesce(d.n, 0)::int as dias_activos,
    coalesce(cb.n, 0)::int as dias_combo,
    coalesce(i.n, 0)::int as invitados,
    coalesce(t.n, 0)::int as tareas,
    coalesce(ap.n, 0)::int as aportes_metas,
    coalesce(mc.n, 0)::int as metas_cumplidas,
    (case when coalesce(mr.mejor, 0) >= 30 then 2.0 when coalesce(mr.mejor, 0) >= 7 then 1.5 else 1.0 end) as multiplicador,
    (
      coalesce(c.n, 0) * 10
      + coalesce(af.n, 0) * 15
      + coalesce(d.n, 0) * 2 * (case when coalesce(mr.mejor, 0) >= 30 then 2 when coalesce(mr.mejor, 0) >= 7 then 1.5 else 1 end)
      + coalesce(cb.n, 0) * 5
      + coalesce(i.n, 0) * 3
      + coalesce(t.n, 0) * 3
      + coalesce(ap.n, 0) * 1
      + coalesce(mc.n, 0) * 50
    )::int as puntos
  from equipo e
  left join calificados c on c.owner_id = e.id
  left join dias_count d on d.owner_id = e.id
  left join mejor_racha mr on mr.owner_id = e.id
  left join combos cb on cb.owner_id = e.id
  left join invitados i on i.owner_id = e.id
  left join tareas t on t.owner_id = e.id
  left join aportes ap on ap.owner_id = e.id
  left join afiliaciones_mes af on af.owner_id = e.id
  left join metas_cumplidas mc on mc.owner_id = e.id
  order by puntos desc, e.nombre;
$$;

grant execute on function team_puntos_mes(text) to authenticated;

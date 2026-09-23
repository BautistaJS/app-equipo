-- Unifica qué cuenta como "actividad" para racha / "días sin actividad" / puntos:
-- hasta ahora solo contaba cargar un cliente, un gasto o un ingreso — dejaba afuera
-- las actividades del Plan de hoy / Desafío semanal (presentaciones, contactos,
-- llamadas, seguimientos, invitaciones a sesión) y ni siquiera abrir la app.
-- Ahora también cuenta:
--  1) actividad_log (lo que ya se carga en "Registrar otras actividades")
--  2) conexiones_diarias (tabla nueva: simplemente haber abierto la app ese día)
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

create table if not exists conexiones_diarias (
  owner_id uuid not null references profiles(id) on delete cascade,
  fecha date not null,
  created_at timestamptz not null default now(),
  primary key (owner_id, fecha)
);

alter table conexiones_diarias enable row level security;

drop policy if exists "conexiones_diarias: cada uno inserta la suya" on conexiones_diarias;
create policy "conexiones_diarias: cada uno inserta la suya"
  on conexiones_diarias for insert
  to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "conexiones_diarias: cada uno ve la suya" on conexiones_diarias;
create policy "conexiones_diarias: cada uno ve la suya"
  on conexiones_diarias for select
  to authenticated
  using (owner_id = auth.uid());

create or replace function team_activity_summary()
returns table(member_id uuid, nombre text, activity_date date)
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
  ),
  actividad as (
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
  )
  select distinct e.id, e.nombre, a.d
  from equipo e
  join actividad a on a.owner_id = e.id
  where a.d >= current_date - interval '90 days'
  order by e.nombre, a.d;
$$;

grant execute on function team_activity_summary() to authenticated;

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
      union
      select owner_id, fecha as d from actividad_log
      union
      select owner_id, fecha as d from conexiones_diarias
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

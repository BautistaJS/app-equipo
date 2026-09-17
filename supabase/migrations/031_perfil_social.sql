-- Perfil más "social" (portada), salud del equipo para admins, y metas
-- personales del mes con visibilidad opcional para el equipo.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

-- ─── 1) Portada de perfil (reutiliza el bucket "avatars", ya con policies
--        por carpeta de usuario) ──────────────────────────────────────────
alter table profiles add column if not exists cover_url text;

-- ─── 2) Salud del equipo (para el panel de Admin) ─────────────────────────
create or replace function team_salud()
returns table(
  member_id uuid,
  nombre text,
  avatar_url text,
  ultima_actividad date,
  dias_sin_actividad int,
  calificados_30d int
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
  actividad as (
    select owner_id, max(d) as ultima from (
      select owner_id, created_at::date as d from clientes
      union
      select owner_id, created_at::date as d from finanzas
      union
      select owner_id, created_at::date as d from ingresos
      union
      select owner_id, created_at::date as d from invitados_presentacion
    ) x group by owner_id
  ),
  calif30 as (
    select owner_id, count(*) as n
    from clientes
    where calificado = true and mes_calificacion >= to_char(current_date - interval '30 days', 'YYYY-MM')
    group by owner_id
  )
  select
    e.id as member_id,
    e.nombre,
    e.avatar_url,
    a.ultima as ultima_actividad,
    coalesce((current_date - a.ultima), 999)::int as dias_sin_actividad,
    coalesce(c.n, 0)::int as calificados_30d
  from equipo e
  left join actividad a on a.owner_id = e.id
  left join calif30 c on c.owner_id = e.id
  order by dias_sin_actividad desc, e.nombre;
$$;

grant execute on function team_salud() to authenticated;

-- ─── 3) Metas personales del mes, con visibilidad opcional para el equipo ─
create table if not exists metas_personales (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  mes text not null,
  objetivo int not null check (objetivo > 0),
  visible boolean not null default true,
  created_at timestamptz not null default now(),
  unique (owner_id, mes)
);

alter table metas_personales enable row level security;

drop policy if exists "metas_personales: cada uno ve la suya" on metas_personales;
create policy "metas_personales: cada uno ve la suya"
  on metas_personales for select
  to authenticated
  using (owner_id = auth.uid());

drop policy if exists "metas_personales: cada uno la crea" on metas_personales;
create policy "metas_personales: cada uno la crea"
  on metas_personales for insert
  to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "metas_personales: cada uno la edita" on metas_personales;
create policy "metas_personales: cada uno la edita"
  on metas_personales for update
  to authenticated
  using (owner_id = auth.uid());

drop policy if exists "metas_personales: cada uno la borra" on metas_personales;
create policy "metas_personales: cada uno la borra"
  on metas_personales for delete
  to authenticated
  using (owner_id = auth.uid());

create or replace function team_metas_personales(target_month text)
returns table(member_id uuid, nombre text, avatar_url text, objetivo int, actual int)
language sql
security definer
set search_path = public
as $$
  select
    m.owner_id as member_id,
    p.nombre,
    p.avatar_url,
    m.objetivo,
    coalesce((
      select count(*) from clientes c
      where c.owner_id = m.owner_id and c.calificado = true and c.mes_calificacion = target_month
    ), 0)::int as actual
  from metas_personales m
  join profiles p on p.id = m.owner_id
  where m.mes = target_month and m.visible = true
  order by actual desc, p.nombre;
$$;

grant execute on function team_metas_personales(text) to authenticated;

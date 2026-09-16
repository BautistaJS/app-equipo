-- Metas de equipo (objetivo mensual grupal) y datos para el reporte
-- mensual del equipo en PDF. Pegar y correr en Supabase: Dashboard >
-- SQL Editor > New query.

create table if not exists metas_equipo (
  id uuid primary key default gen_random_uuid(),
  mes text not null, -- 'YYYY-MM'
  tipo text not null check (tipo in ('clientes_nuevos', 'comision')),
  objetivo numeric not null,
  created_by uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (mes, tipo)
);

alter table metas_equipo enable row level security;

drop policy if exists "metas_equipo: todos leen" on metas_equipo;
create policy "metas_equipo: todos leen"
  on metas_equipo for select
  to authenticated
  using (true);

drop policy if exists "metas_equipo: admins insertan" on metas_equipo;
create policy "metas_equipo: admins insertan"
  on metas_equipo for insert
  to authenticated
  with check (exists (select 1 from profiles where id = auth.uid() and is_admin));

drop policy if exists "metas_equipo: admins actualizan" on metas_equipo;
create policy "metas_equipo: admins actualizan"
  on metas_equipo for update
  to authenticated
  using (exists (select 1 from profiles where id = auth.uid() and is_admin));

drop policy if exists "metas_equipo: admins borran" on metas_equipo;
create policy "metas_equipo: admins borran"
  on metas_equipo for delete
  to authenticated
  using (exists (select 1 from profiles where id = auth.uid() and is_admin));

-- Reporte mensual del equipo completo (no solo la red de quien llama):
-- clientes nuevos, comisión propia y spread+cpa por persona, para un mes
-- dado. Sirve tanto para la barra de progreso de la meta de equipo como
-- para el PDF de fin de mes.
create or replace function team_month_report(target_month text)
returns table (member_id uuid, nombre text, clientes_nuevos int, comision numeric, ingreso_ars numeric)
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
    (
      select count(*) from clientes c
      where c.owner_id = e.id and c.fecha is not null and to_char(c.fecha, 'YYYY-MM') = target_month
    )::int as clientes_nuevos,
    coalesce((
      select sum(c.comision) from clientes c
      where c.owner_id = e.id and c.calificado and c.mes_calificacion = target_month
    ), 0) as comision,
    coalesce((
      select sum(i.monto_ars) from ingresos i
      where i.owner_id = e.id and i.mes = target_month
    ), 0) as ingreso_ars
  from equipo e
  order by e.nombre;
$$;

grant execute on function team_month_report(text) to authenticated;

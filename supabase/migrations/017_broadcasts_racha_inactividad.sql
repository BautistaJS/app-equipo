-- Historial de mensajes del admin, racha de actividad del equipo y aviso
-- automático de inactividad. Pegar y correr en Supabase: Dashboard > SQL
-- Editor > New query.

-- ─── 1) Historial de broadcasts ──────────────────────────────────────────
create table if not exists broadcasts (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references profiles(id) on delete cascade,
  from_nombre text not null,
  titulo text not null,
  cuerpo text not null,
  created_at timestamptz not null default now()
);

alter table broadcasts enable row level security;

drop policy if exists "broadcasts: solo admins leen" on broadcasts;
create policy "broadcasts: solo admins leen"
  on broadcasts for select
  to authenticated
  using (exists (select 1 from profiles where id = auth.uid() and is_admin));

-- send_broadcast ahora también deja registro en broadcasts.
create or replace function send_broadcast(p_titulo text, p_cuerpo text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_nombre text;
  caller_is_admin boolean;
begin
  select nombre, is_admin
    into caller_nombre, caller_is_admin
  from profiles
  where id = auth.uid();

  if not coalesce(caller_is_admin, false) then
    raise exception 'Solo un admin puede enviar mensajes a todo el equipo';
  end if;

  insert into notificaciones (owner_id, tipo, titulo, cuerpo, from_nombre)
  select id, 'admin', p_titulo, p_cuerpo, caller_nombre
  from profiles;

  insert into broadcasts (from_id, from_nombre, titulo, cuerpo)
  values (auth.uid(), caller_nombre, p_titulo, p_cuerpo);
end;
$$;

-- ─── 2) Racha de actividad — permite el nuevo tipo de notificación ───────
alter table notificaciones drop constraint if exists notificaciones_tipo_check;
alter table notificaciones add constraint notificaciones_tipo_check
  check (tipo in ('cliente_viejo', 'admin', 'inactividad'));

-- Devuelve, para todo el equipo (no solo la red de quien llama), un
-- registro por día en el que cada persona cargó algo — cliente, ingreso o
-- gasto — en los últimos 90 días. Ni montos ni nombres de clientes, solo
-- fechas, para calcular racha e inactividad sin exponer datos privados.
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
  )
  select distinct e.id, e.nombre, a.d
  from equipo e
  join actividad a on a.owner_id = e.id
  where a.d >= current_date - interval '90 days'
  order by e.nombre, a.d;
$$;

grant execute on function team_activity_summary() to authenticated;

-- ─── 3) Aviso automático de inactividad (cron, mismo secreto que clientes viejos) ───
create or replace function scan_inactivos_cron(p_secret text)
returns table(owner_id uuid, titulo text, cuerpo text)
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
  with recursive equipo as (
    select id, nombre, referred_by, created_at, 0 as depth
    from profiles
    where referred_by is null
    union all
    select p.id, p.nombre, p.referred_by, p.created_at, e.depth + 1
    from profiles p
    join equipo e on p.referred_by = e.id
  ),
  actividad as (
    select x.owner_id, max(x.created_at::date) as ultima
    from (
      select clientes.owner_id, clientes.created_at from clientes
      union all
      select finanzas.owner_id, finanzas.created_at from finanzas
      union all
      select ingresos.owner_id, ingresos.created_at from ingresos
    ) x
    group by x.owner_id
  ),
  inactivos as (
    select e.id as owner_id, e.nombre,
      coalesce(a.ultima, e.created_at::date) as ultima_actividad
    from equipo e
    left join actividad a on a.owner_id = e.id
    where e.created_at < now() - interval '7 days'
      and coalesce(a.ultima, e.created_at::date) < (current_date - interval '7 days')
      and not exists (
        select 1 from notificaciones n
        where n.owner_id = e.id
          and n.tipo = 'inactividad'
          and n.created_at > now() - interval '7 days'
      )
  ),
  nuevos as (
    insert into notificaciones as ntf (owner_id, tipo, titulo, cuerpo)
    select i.owner_id, 'inactividad', 'Hace tiempo que no cargás nada',
      'No registraste actividad (clientes, ingresos o gastos) desde el ' ||
        to_char(i.ultima_actividad, 'DD/MM/YYYY') || '. ¡Volvé a sumar!'
    from inactivos i
    returning ntf.owner_id as ret_owner_id, ntf.titulo as ret_titulo, ntf.cuerpo as ret_cuerpo
  )
  select ret_owner_id, ret_titulo, ret_cuerpo from nuevos;
end;
$$;

revoke all on function scan_inactivos_cron(text) from public;
grant execute on function scan_inactivos_cron(text) to anon, authenticated;

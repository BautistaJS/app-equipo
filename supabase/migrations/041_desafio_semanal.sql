-- Desafío semanal: cada uno registra actividades (presentaciones, contactos
-- en frío, llamadas 1 a 1, seguimientos, sesiones en vivo, entradas) y se
-- elige un desafío de la semana (una tarea + una meta). Los rankings y los
-- premios por conducta salen de una sola función que ve todo el equipo.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

create table if not exists actividad_log (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  tipo text not null,
  cantidad int not null default 1 check (cantidad > 0),
  fecha date not null default current_date,
  created_at timestamptz not null default now()
);
create index if not exists actividad_log_owner_fecha on actividad_log (owner_id, fecha);
alter table actividad_log enable row level security;

drop policy if exists "actividad_log: cada uno ve la suya" on actividad_log;
create policy "actividad_log: cada uno ve la suya" on actividad_log for select to authenticated using (owner_id = auth.uid());
drop policy if exists "actividad_log: cada uno carga la suya" on actividad_log;
create policy "actividad_log: cada uno carga la suya" on actividad_log for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists "actividad_log: cada uno borra la suya" on actividad_log;
create policy "actividad_log: cada uno borra la suya" on actividad_log for delete to authenticated using (owner_id = auth.uid());

create table if not exists desafios_semanales (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  semana date not null,
  tipo text not null,
  meta int not null check (meta > 0),
  created_at timestamptz not null default now(),
  unique (owner_id, semana)
);
alter table desafios_semanales enable row level security;

drop policy if exists "desafios: cada uno ve el suyo" on desafios_semanales;
create policy "desafios: cada uno ve el suyo" on desafios_semanales for select to authenticated using (owner_id = auth.uid());
drop policy if exists "desafios: cada uno crea el suyo" on desafios_semanales;
create policy "desafios: cada uno crea el suyo" on desafios_semanales for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists "desafios: cada uno edita el suyo" on desafios_semanales;
create policy "desafios: cada uno edita el suyo" on desafios_semanales for update to authenticated using (owner_id = auth.uid());
drop policy if exists "desafios: cada uno borra el suyo" on desafios_semanales;
create policy "desafios: cada uno borra el suyo" on desafios_semanales for delete to authenticated using (owner_id = auth.uid());

-- p_semana = lunes de la semana. Devuelve una fila por persona del equipo entero.
create or replace function desafio_semana(p_semana date)
returns table(
  member_id uuid,
  nombre text,
  avatar_url text,
  total int,
  seguimientos int,
  presentaciones int,
  conversaciones int,
  dias_activos int,
  total_prev int,
  nuevos_clientes int
)
language sql
security definer
set search_path = public
as $$
  with recursive equipo as (
    select id, nombre, avatar_url, referred_by from profiles where referred_by is null
    union all
    select p.id, p.nombre, p.avatar_url, p.referred_by from profiles p join equipo e on p.referred_by = e.id
  ),
  actual as (
    select l.owner_id as a_owner,
      sum(l.cantidad)::int as a_total,
      coalesce(sum(l.cantidad) filter (where l.tipo = 'seguimiento'), 0)::int as a_seg,
      coalesce(sum(l.cantidad) filter (where l.tipo = 'presentacion'), 0)::int as a_pres,
      coalesce(sum(l.cantidad) filter (where l.tipo in ('contacto_frio', 'llamada_1a1')), 0)::int as a_conv,
      count(distinct l.fecha)::int as a_dias
    from actividad_log l
    where l.fecha between p_semana and p_semana + 6
    group by l.owner_id
  ),
  previa as (
    select l.owner_id as v_owner, sum(l.cantidad)::int as v_total
    from actividad_log l
    where l.fecha between p_semana - 7 and p_semana - 1
    group by l.owner_id
  ),
  nuevos as (
    select c.owner_id as n_owner, count(*)::int as n_total
    from clientes c
    where c.fecha between p_semana and p_semana + 6
    group by c.owner_id
  )
  select
    e.id,
    e.nombre,
    e.avatar_url,
    coalesce(a.a_total, 0),
    coalesce(a.a_seg, 0),
    coalesce(a.a_pres, 0),
    coalesce(a.a_conv, 0),
    coalesce(a.a_dias, 0),
    coalesce(v.v_total, 0),
    coalesce(n.n_total, 0)
  from equipo e
  left join actual a on a.a_owner = e.id
  left join previa v on v.v_owner = e.id
  left join nuevos n on n.n_owner = e.id
  order by e.nombre;
$$;

grant execute on function desafio_semana(date) to authenticated;

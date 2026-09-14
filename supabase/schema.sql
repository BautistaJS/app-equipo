-- Cartera en Equipo — esquema completo.
-- Pegar y correr esto una sola vez en Supabase: Dashboard > SQL Editor > New query.

-- ─── profiles ────────────────────────────────────────────────────────────
-- Un perfil por usuario autenticado. referred_by arma el árbol de equipo:
-- null = líder (primera persona), si no, apunta a quien lo invitó.
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null,
  referred_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table profiles enable row level security;

create policy "profiles: cualquiera logueado puede ver los nombres"
  on profiles for select
  to authenticated
  using (true);

create policy "profiles: cada uno crea su propio perfil"
  on profiles for insert
  to authenticated
  with check (auth.uid() = id);

create policy "profiles: cada uno edita su propio perfil"
  on profiles for update
  to authenticated
  using (auth.uid() = id);

-- ─── clientes ────────────────────────────────────────────────────────────
-- Privados: cada usuario solo ve y edita los suyos.
create table if not exists clientes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  nombre text not null,
  telefono text,
  fecha date,
  fondeo text,
  cuenta text,
  comision numeric,
  calificado boolean not null default false,
  mes_calificacion text, -- 'YYYY-MM'
  created_at timestamptz not null default now()
);

alter table clientes enable row level security;

create policy "clientes: solo el dueño"
  on clientes for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create index if not exists clientes_owner_idx on clientes(owner_id);

-- ─── finanzas ────────────────────────────────────────────────────────────
-- Privados: cada usuario solo ve y edita los suyos.
create table if not exists finanzas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  tipo text not null check (tipo in ('gasto', 'ahorro', 'inversion', 'sueno')),
  fecha date,
  categoria text,
  descripcion text not null,
  monto numeric not null,
  created_at timestamptz not null default now()
);

alter table finanzas enable row level security;

create policy "finanzas: solo el dueño"
  on finanzas for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create index if not exists finanzas_owner_idx on finanzas(owner_id);

-- ─── settings ────────────────────────────────────────────────────────────
-- Una sola fila compartida: tipo de cambio y comisión indirecta por nivel
-- (nivel 1 = tu afiliado directo, nivel 2 = el afiliado de tu afiliado, etc).
create table if not exists settings (
  id int primary key default 1,
  usd_rate numeric not null default 1570,
  comision_indirecta jsonb not null default '{"1": 35, "2": 20}'::jsonb,
  constraint settings_singleton check (id = 1)
);

insert into settings (id) values (1) on conflict (id) do nothing;

alter table settings enable row level security;

create policy "settings: cualquiera logueado puede leer"
  on settings for select
  to authenticated
  using (true);

create policy "settings: cualquiera logueado puede editar"
  on settings for update
  to authenticated
  using (true);

-- ─── team_commission_summary ────────────────────────────────────────────
-- Devuelve, para quien la llama, su árbol de referidos con la cantidad de
-- clientes calificados de cada uno en el mes pedido y la comisión indirecta
-- que le corresponde a quien llama. SECURITY DEFINER: puede leer clientes
-- de otros usuarios para contar, pero solo devuelve el conteo agregado
-- (nunca nombres, teléfonos ni montos individuales de clientes ajenos) —
-- así se respeta la privacidad de cada afiliado.
create or replace function team_commission_summary(target_month text)
returns table (
  member_id uuid,
  nombre text,
  depth int,
  referred_by uuid,
  qualified_count int,
  own_commission_sum numeric,
  rate numeric,
  monto numeric
)
language sql
security definer
set search_path = public
as $$
  with recursive downline as (
    select id, nombre, referred_by, 1 as depth
    from profiles
    where referred_by = auth.uid()
    union all
    select p.id, p.nombre, p.referred_by, d.depth + 1
    from profiles p
    join downline d on p.referred_by = d.id
  ),
  rates as (
    select coalesce(comision_indirecta, '{}'::jsonb) as r from settings where id = 1
  )
  select
    d.id as member_id,
    d.nombre,
    d.depth,
    d.referred_by,
    count(c.id) filter (
      where c.calificado and c.mes_calificacion = target_month
    )::int as qualified_count,
    coalesce(sum(c.comision) filter (
      where c.calificado and c.mes_calificacion = target_month
    ), 0) as own_commission_sum,
    coalesce((select (r ->> d.depth::text)::numeric from rates), 0) as rate,
    count(c.id) filter (
      where c.calificado and c.mes_calificacion = target_month
    )::int * coalesce((select (r ->> d.depth::text)::numeric from rates), 0) as monto
  from downline d
  left join clientes c on c.owner_id = d.id
  group by d.id, d.nombre, d.depth, d.referred_by
  order by d.depth, d.nombre;
$$;

grant execute on function team_commission_summary(text) to authenticated;

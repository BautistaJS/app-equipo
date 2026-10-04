-- Gastos fijos mensuales + Plan de ahorro BMW X1.
-- Privado: cada usuario solo ve y edita lo suyo.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query > Run.

create table if not exists gastos_fijos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  nombre text not null,
  monto numeric not null check (monto >= 0),
  moneda text not null default 'ARS' check (moneda in ('USD', 'ARS')),
  -- En qué situación cuenta: siempre, solo la actual, o solo con el depto nuevo.
  aplica text not null default 'ambas' check (aplica in ('ambas', 'actual', 'nuevo')),
  created_at timestamptz not null default now()
);

create table if not exists plan_bmw (
  owner_id uuid primary key references profiles(id) on delete cascade,
  precio numeric not null default 28900,
  meses_colchon numeric not null default 3,
  pct_anticipo numeric not null default 40,
  ahorro_mensual numeric not null default 1500,
  ahorrado_inicial numeric not null default 0,
  situacion text not null default 'actual' check (situacion in ('actual', 'nuevo')),
  updated_at timestamptz not null default now()
);

create table if not exists plan_bmw_aportes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  mes text not null, -- YYYY-MM
  monto numeric not null check (monto > 0),
  created_at timestamptz not null default now()
);

alter table gastos_fijos enable row level security;
alter table plan_bmw enable row level security;
alter table plan_bmw_aportes enable row level security;

drop policy if exists "gastos_fijos: solo el dueño" on gastos_fijos;
create policy "gastos_fijos: solo el dueño" on gastos_fijos for all to authenticated
  using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

drop policy if exists "plan_bmw: solo el dueño" on plan_bmw;
create policy "plan_bmw: solo el dueño" on plan_bmw for all to authenticated
  using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

drop policy if exists "plan_bmw_aportes: solo el dueño" on plan_bmw_aportes;
create policy "plan_bmw_aportes: solo el dueño" on plan_bmw_aportes for all to authenticated
  using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create index if not exists gastos_fijos_owner_idx on gastos_fijos(owner_id, created_at);
create index if not exists plan_bmw_aportes_owner_idx on plan_bmw_aportes(owner_id, mes desc);

-- Ingresos: spread diario + CPA mensual, y preferencias personales
-- (tipo de cambio, % de ahorro por default). Pegar y correr en
-- Supabase: Dashboard > SQL Editor > New query.

-- ─── user_settings ───────────────────────────────────────────────────────
-- A diferencia de `settings` (comisión de equipo, compartida), esto es
-- por persona: cada uno tiene su propio tipo de cambio y % de ahorro.
create table if not exists user_settings (
  owner_id uuid primary key references profiles(id) on delete cascade,
  usd_rate numeric not null default 1570,
  ahorro_pct_default numeric not null default 20
);

alter table user_settings enable row level security;

create policy "user_settings: solo el dueño"
  on user_settings for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

-- ─── ingresos ────────────────────────────────────────────────────────────
-- tipo 'spread': ingreso del día, con su % de ahorro calculado.
-- tipo 'cpa': ingreso mensual por cuentas calificadas.
create table if not exists ingresos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  tipo text not null check (tipo in ('spread', 'cpa')),
  fecha date not null,
  mes text not null, -- 'YYYY-MM', para agrupar spread y cpa por igual
  moneda text not null default 'ARS' check (moneda in ('ARS', 'USD')),
  monto_original numeric not null,
  monto_ars numeric not null,
  ahorro_pct numeric,
  ahorro_monto numeric,
  created_at timestamptz not null default now()
);

alter table ingresos enable row level security;

create policy "ingresos: solo el dueño"
  on ingresos for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create index if not exists ingresos_owner_idx on ingresos(owner_id);
create index if not exists ingresos_owner_mes_idx on ingresos(owner_id, mes);

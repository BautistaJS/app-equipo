-- Finanzas → Inversiones: lo que ya tenías (mes = 'inicial') y el aporte de cada mes, por activo.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query > Run.

create table if not exists inversion_aportes (
  owner_id uuid not null references profiles(id) on delete cascade,
  activo text not null check (activo in ('BTC', 'UNI', 'SP500')),
  mes text not null check (mes = 'inicial' or mes ~ '^\d{4}-\d{2}$'),
  monto numeric not null,
  unidades numeric not null,
  created_at timestamptz not null default now(),
  primary key (owner_id, activo, mes)
);
alter table inversion_aportes enable row level security;
drop policy if exists "inversion_aportes: solo el dueño" on inversion_aportes;
create policy "inversion_aportes: solo el dueño" on inversion_aportes for all to authenticated
  using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

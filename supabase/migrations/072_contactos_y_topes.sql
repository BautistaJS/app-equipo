-- "A quién escribir hoy" (marcar como hecho) y tope mensual por categoría de gasto.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query > Run.

create table if not exists cliente_contactos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  cliente_id uuid not null references clientes(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists cliente_contactos_owner_idx on cliente_contactos(owner_id, created_at desc);

create table if not exists presupuestos (
  owner_id uuid not null references profiles(id) on delete cascade,
  categoria text not null,
  monto numeric not null check (monto > 0),
  primary key (owner_id, categoria)
);

alter table cliente_contactos enable row level security;
alter table presupuestos enable row level security;

drop policy if exists "cliente_contactos: solo el dueño" on cliente_contactos;
create policy "cliente_contactos: solo el dueño" on cliente_contactos for all to authenticated
  using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

drop policy if exists "presupuestos: solo el dueño" on presupuestos;
create policy "presupuestos: solo el dueño" on presupuestos for all to authenticated
  using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

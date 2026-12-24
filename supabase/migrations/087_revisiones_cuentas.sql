-- Revisiones de cuenta: el resumen de cada PDF revisado, para comparar cómo operan. El PDF no se guarda.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query > Run.

create table if not exists revisiones_cuentas (
  owner_id uuid not null references profiles(id) on delete cascade,
  cuenta text not null,
  cliente_id uuid references clientes(id) on delete set null,
  desde date,
  hasta date,
  datos jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (owner_id, cuenta)
);
alter table revisiones_cuentas enable row level security;
drop policy if exists "revisiones_cuentas: solo el dueño" on revisiones_cuentas;
create policy "revisiones_cuentas: solo el dueño" on revisiones_cuentas for all to authenticated
  using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

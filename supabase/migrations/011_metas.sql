-- Metas de ahorro ("Sueños"): un objetivo en pesos con progreso, calculado
-- sumando los movimientos de finanzas tipo 'sueno' cuya categoría coincide
-- con el título de la meta. Privadas: cada usuario solo ve y edita las suyas.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

create table if not exists metas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  titulo text not null,
  monto_objetivo numeric not null,
  created_at timestamptz not null default now()
);

alter table metas enable row level security;

create policy "metas: solo el dueño"
  on metas for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create index if not exists metas_owner_idx on metas(owner_id);

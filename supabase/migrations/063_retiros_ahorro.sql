-- Retiros del ahorro: cuando sacás plata del ahorro general o de una meta para gastarla
-- y la vas a devolver. Queda pendiente hasta que se devuelve (total o en partes).
-- Privado: cada usuario solo ve y edita los suyos.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

create table if not exists retiros_ahorro (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  fecha date not null default current_date,
  monto numeric not null check (monto > 0),
  -- null = salió del "ahorro sin asignar"; si no, de esa meta.
  meta_id uuid references metas(id) on delete cascade,
  descripcion text not null,
  devuelto numeric not null default 0 check (devuelto >= 0),
  created_at timestamptz not null default now()
);

alter table retiros_ahorro enable row level security;

drop policy if exists "retiros_ahorro: solo el dueño" on retiros_ahorro;
create policy "retiros_ahorro: solo el dueño"
  on retiros_ahorro for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create index if not exists retiros_ahorro_owner_idx on retiros_ahorro(owner_id, created_at desc);

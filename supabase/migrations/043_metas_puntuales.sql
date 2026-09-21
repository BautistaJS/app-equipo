-- Metas puntuales del equipo (evento, presentación, etc.): sin mes, con nombre
-- propio y una fecha límite opcional. Todos suman aportes; los admins gestionan.

create table if not exists metas_puntuales (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  emoji text not null default '🎯',
  objetivo numeric not null check (objetivo > 0),
  fecha_limite date,
  created_by uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists metas_puntuales_aportes (
  id uuid primary key default gen_random_uuid(),
  meta_id uuid not null references metas_puntuales(id) on delete cascade,
  owner_id uuid not null references profiles(id) on delete cascade,
  cantidad int not null check (cantidad > 0),
  created_at timestamptz not null default now()
);

alter table metas_puntuales enable row level security;
alter table metas_puntuales_aportes enable row level security;

drop policy if exists "metas_puntuales: todos leen" on metas_puntuales;
create policy "metas_puntuales: todos leen" on metas_puntuales
  for select to authenticated using (true);

drop policy if exists "metas_puntuales: admins escriben" on metas_puntuales;
create policy "metas_puntuales: admins escriben" on metas_puntuales
  for all to authenticated
  using (exists (select 1 from profiles where id = auth.uid() and is_admin))
  with check (exists (select 1 from profiles where id = auth.uid() and is_admin));

drop policy if exists "aportes: todos leen" on metas_puntuales_aportes;
create policy "aportes: todos leen" on metas_puntuales_aportes
  for select to authenticated using (true);

drop policy if exists "aportes: cada uno suma lo suyo" on metas_puntuales_aportes;
create policy "aportes: cada uno suma lo suyo" on metas_puntuales_aportes
  for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists "aportes: cada uno borra lo suyo" on metas_puntuales_aportes;
create policy "aportes: cada uno borra lo suyo" on metas_puntuales_aportes
  for delete to authenticated using (owner_id = auth.uid());

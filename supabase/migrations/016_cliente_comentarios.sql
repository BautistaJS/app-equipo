-- Comentarios por cliente, para coordinar con el equipo sin salir de la
-- app. Visibles para todo el equipo (mismo criterio que "profiles"),
-- cada uno solo puede escribir con su propio owner_id y borrar lo suyo
-- (o un admin, cualquiera).
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

create table if not exists cliente_comentarios (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references clientes(id) on delete cascade,
  owner_id uuid not null references profiles(id) on delete cascade,
  mensaje text not null,
  created_at timestamptz not null default now()
);

create index if not exists cliente_comentarios_cliente_id_idx on cliente_comentarios(cliente_id);

alter table cliente_comentarios enable row level security;

drop policy if exists "cliente_comentarios: equipo lee todo" on cliente_comentarios;
create policy "cliente_comentarios: equipo lee todo"
  on cliente_comentarios for select
  to authenticated
  using (true);

drop policy if exists "cliente_comentarios: cada uno postea el suyo" on cliente_comentarios;
create policy "cliente_comentarios: cada uno postea el suyo"
  on cliente_comentarios for insert
  to authenticated
  with check (owner_id = auth.uid());

-- Salvavidas: por si esta migración corre en un proyecto donde 012_admin_roles.sql
-- todavía no se aplicó (no-op si la columna ya existe).
alter table profiles add column if not exists is_admin boolean not null default false;

drop policy if exists "cliente_comentarios: borra el propio o admin" on cliente_comentarios;
create policy "cliente_comentarios: borra el propio o admin"
  on cliente_comentarios for delete
  to authenticated
  using (
    owner_id = auth.uid()
    or exists (select 1 from profiles where id = auth.uid() and is_admin)
  );

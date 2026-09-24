-- Sección "Eventos": los admins cargan eventos importantes (ej. un evento
-- presencial) y cada persona anota las entradas que va vendiendo, con los datos
-- del comprador (nombre, teléfono, etc.).
--  - eventos: los ve cualquiera, solo un admin los crea/edita/borra.
--  - evento_entradas: cada uno ve y maneja las suyas; un admin ve y edita todas
--    (los datos del comprador no se comparten con el resto del equipo).
--  - eventos_totales(): total de entradas por evento para mostrar el avance del
--    equipo entero sin exponer datos de compradores.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

create table if not exists eventos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  descripcion text,
  lugar text,
  fecha_hora timestamptz not null,
  precio numeric,
  meta_entradas int check (meta_entradas is null or meta_entradas > 0),
  created_by uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table eventos enable row level security;

drop policy if exists "eventos: todos leen" on eventos;
create policy "eventos: todos leen" on eventos for select to authenticated using (true);

drop policy if exists "eventos: admins insertan" on eventos;
create policy "eventos: admins insertan" on eventos for insert to authenticated
  with check (exists (select 1 from profiles where id = auth.uid() and is_admin));

drop policy if exists "eventos: admins actualizan" on eventos;
create policy "eventos: admins actualizan" on eventos for update to authenticated
  using (exists (select 1 from profiles where id = auth.uid() and is_admin));

drop policy if exists "eventos: admins borran" on eventos;
create policy "eventos: admins borran" on eventos for delete to authenticated
  using (exists (select 1 from profiles where id = auth.uid() and is_admin));

create table if not exists evento_entradas (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references eventos(id) on delete cascade,
  owner_id uuid not null references profiles(id) on delete cascade,
  comprador_nombre text not null,
  telefono text,
  email text,
  cantidad int not null default 1 check (cantidad > 0),
  pagado boolean not null default false,
  notas text,
  created_at timestamptz not null default now()
);
create index if not exists evento_entradas_evento on evento_entradas (evento_id);
create index if not exists evento_entradas_owner on evento_entradas (owner_id);

alter table evento_entradas enable row level security;

drop policy if exists "evento_entradas: dueño o admin leen" on evento_entradas;
create policy "evento_entradas: dueño o admin leen" on evento_entradas for select to authenticated
  using (owner_id = auth.uid() or exists (select 1 from profiles where id = auth.uid() and is_admin));

drop policy if exists "evento_entradas: cada uno carga las suyas" on evento_entradas;
create policy "evento_entradas: cada uno carga las suyas" on evento_entradas for insert to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "evento_entradas: dueño o admin editan" on evento_entradas;
create policy "evento_entradas: dueño o admin editan" on evento_entradas for update to authenticated
  using (owner_id = auth.uid() or exists (select 1 from profiles where id = auth.uid() and is_admin));

drop policy if exists "evento_entradas: dueño o admin borran" on evento_entradas;
create policy "evento_entradas: dueño o admin borran" on evento_entradas for delete to authenticated
  using (owner_id = auth.uid() or exists (select 1 from profiles where id = auth.uid() and is_admin));

create or replace function eventos_totales()
returns table(evento_id uuid, entradas bigint, vendedores bigint)
language sql
security definer
set search_path = public
as $$
  select e.evento_id, coalesce(sum(e.cantidad), 0)::bigint, count(distinct e.owner_id)::bigint
  from evento_entradas e
  where auth.uid() is not null
  group by e.evento_id;
$$;

grant execute on function eventos_totales() to authenticated;

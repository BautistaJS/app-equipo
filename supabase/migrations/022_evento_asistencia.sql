-- Confirmación de asistencia a las llamadas grupales del calendario.
-- Visible para todo el equipo, cada uno solo puede confirmar/cambiar la
-- suya propia. Pegar y correr en Supabase: Dashboard > SQL Editor > New
-- query.

create table if not exists evento_asistencia (
  evento_id uuid not null references eventos_calendario(id) on delete cascade,
  owner_id uuid not null references profiles(id) on delete cascade,
  owner_nombre text not null,
  confirmado boolean not null,
  created_at timestamptz not null default now(),
  primary key (evento_id, owner_id)
);

alter table evento_asistencia enable row level security;

drop policy if exists "asistencia: todos leen" on evento_asistencia;
create policy "asistencia: todos leen"
  on evento_asistencia for select
  to authenticated
  using (true);

drop policy if exists "asistencia: cada uno confirma la suya" on evento_asistencia;
create policy "asistencia: cada uno confirma la suya"
  on evento_asistencia for insert
  to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "asistencia: cada uno actualiza la suya" on evento_asistencia;
create policy "asistencia: cada uno actualiza la suya"
  on evento_asistencia for update
  to authenticated
  using (owner_id = auth.uid());

drop policy if exists "asistencia: cada uno borra la suya" on evento_asistencia;
create policy "asistencia: cada uno borra la suya"
  on evento_asistencia for delete
  to authenticated
  using (owner_id = auth.uid());

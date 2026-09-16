-- Sección Calendario: llamadas grupales que agendan los admins, y
-- solicitudes de llamada (grupal o individual con un admin puntual) que
-- puede mandar cualquiera. Pegar y correr en Supabase: Dashboard > SQL
-- Editor > New query.

-- ─── 1) Eventos de calendario (llamadas agendadas) ───────────────────────
create table if not exists eventos_calendario (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references profiles(id) on delete cascade,
  titulo text not null,
  descripcion text,
  fecha_hora timestamptz not null,
  created_at timestamptz not null default now()
);

alter table eventos_calendario enable row level security;

drop policy if exists "eventos_calendario: todos leen" on eventos_calendario;
create policy "eventos_calendario: todos leen"
  on eventos_calendario for select
  to authenticated
  using (true);

drop policy if exists "eventos_calendario: admins insertan" on eventos_calendario;
create policy "eventos_calendario: admins insertan"
  on eventos_calendario for insert
  to authenticated
  with check (exists (select 1 from profiles where id = auth.uid() and is_admin));

drop policy if exists "eventos_calendario: admins actualizan" on eventos_calendario;
create policy "eventos_calendario: admins actualizan"
  on eventos_calendario for update
  to authenticated
  using (exists (select 1 from profiles where id = auth.uid() and is_admin));

drop policy if exists "eventos_calendario: admins borran" on eventos_calendario;
create policy "eventos_calendario: admins borran"
  on eventos_calendario for delete
  to authenticated
  using (exists (select 1 from profiles where id = auth.uid() and is_admin));

-- ─── 2) Solicitudes de llamada ────────────────────────────────────────────
create table if not exists solicitudes_llamada (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  owner_nombre text not null,
  tipo text not null check (tipo in ('grupal', 'individual')),
  admin_id uuid references profiles(id) on delete set null,
  admin_nombre text,
  motivo text not null,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'agendada', 'rechazada')),
  fecha_hora timestamptz,
  created_at timestamptz not null default now()
);

alter table solicitudes_llamada enable row level security;

drop policy if exists "solicitudes: dueño o admin lee" on solicitudes_llamada;
create policy "solicitudes: dueño o admin lee"
  on solicitudes_llamada for select
  to authenticated
  using (owner_id = auth.uid() or exists (select 1 from profiles where id = auth.uid() and is_admin));

drop policy if exists "solicitudes: cada uno crea la suya" on solicitudes_llamada;
create policy "solicitudes: cada uno crea la suya"
  on solicitudes_llamada for insert
  to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "solicitudes: admins actualizan" on solicitudes_llamada;
create policy "solicitudes: admins actualizan"
  on solicitudes_llamada for update
  to authenticated
  using (exists (select 1 from profiles where id = auth.uid() and is_admin));

-- ─── 3) Aviso puntual a un solo usuario (admin -> alguien específico) ────
-- notificaciones tiene RLS "solo el dueño", así que un admin no puede
-- insertar directo en la bandeja de otro — esta función puentea eso a
-- propósito, solo para admins, para avisar de una solicitud aceptada o
-- rechazada.
create or replace function notify_user(target_id uuid, p_titulo text, p_cuerpo text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_is_admin boolean;
begin
  select is_admin into caller_is_admin from profiles where id = auth.uid();
  if not coalesce(caller_is_admin, false) then
    raise exception 'Solo un admin puede notificar a otro usuario';
  end if;

  insert into notificaciones (owner_id, tipo, titulo, cuerpo)
  values (target_id, 'admin', p_titulo, p_cuerpo);
end;
$$;

grant execute on function notify_user(uuid, text, text) to authenticated;

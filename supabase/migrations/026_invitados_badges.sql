-- Meta de equipo "Invitados a presentación" (con aporte por persona) +
-- insignias persistidas por perfil (para poder avisar por push cuando
-- alguien desbloquea una nueva y mostrarlas en el roster del equipo).
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

-- ─── 1) Invitados a presentación ──────────────────────────────────────────
create table if not exists invitados_presentacion (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  fecha date not null default current_date,
  mes text not null,
  cantidad int not null check (cantidad > 0),
  created_at timestamptz not null default now()
);

alter table invitados_presentacion enable row level security;

drop policy if exists "invitados: cada uno ve lo suyo" on invitados_presentacion;
create policy "invitados: cada uno ve lo suyo"
  on invitados_presentacion for select
  to authenticated
  using (owner_id = auth.uid());

drop policy if exists "invitados: cada uno agrega lo suyo" on invitados_presentacion;
create policy "invitados: cada uno agrega lo suyo"
  on invitados_presentacion for insert
  to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "invitados: cada uno borra lo suyo" on invitados_presentacion;
create policy "invitados: cada uno borra lo suyo"
  on invitados_presentacion for delete
  to authenticated
  using (owner_id = auth.uid());

-- Aporte de cada miembro del equipo entero (no solo la red de quien llama)
-- a la meta de invitados de un mes dado.
create or replace function team_invitados_summary(target_month text)
returns table (member_id uuid, nombre text, cantidad int)
language sql
security definer
set search_path = public
as $$
  with recursive equipo as (
    select id, nombre, referred_by, 0 as depth
    from profiles
    where referred_by is null
    union all
    select p.id, p.nombre, p.referred_by, e.depth + 1
    from profiles p
    join equipo e on p.referred_by = e.id
  )
  select
    e.id as member_id,
    e.nombre,
    coalesce((
      select sum(i.cantidad) from invitados_presentacion i
      where i.owner_id = e.id and i.mes = target_month
    ), 0)::int as cantidad
  from equipo e
  order by cantidad desc, e.nombre;
$$;

grant execute on function team_invitados_summary(text) to authenticated;

alter table metas_equipo drop constraint if exists metas_equipo_tipo_check;
alter table metas_equipo add constraint metas_equipo_tipo_check
  check (tipo in ('clientes_nuevos', 'comision', 'invitados_presentacion'));

-- ─── 2) Insignias persistidas (para push al desbloquear + mostrar en el equipo) ──
alter table profiles add column if not exists badges_unlocked text[] not null default '{}';

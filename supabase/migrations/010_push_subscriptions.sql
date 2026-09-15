-- Suscripciones de notificaciones push del navegador (Web Push). Cada
-- usuario puede tener varias (un dispositivo/navegador cada una). Privadas
-- salvo para el envío del broadcast del líder, que necesita alcanzar a
-- todo el equipo — de ahí la función SECURITY DEFINER de abajo, igual que
-- send_broadcast.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

alter table push_subscriptions enable row level security;

create policy "push_subscriptions: solo el dueño"
  on push_subscriptions for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create index if not exists push_subscriptions_owner_idx on push_subscriptions(owner_id);

-- Devuelve TODAS las suscripciones push, para que el backend le mande el
-- push de broadcast a todo el equipo. Solo funciona si quien llama es el
-- líder (mismo chequeo que send_broadcast) — nadie más puede leer
-- suscripciones ajenas.
create or replace function get_all_push_subscriptions()
returns table (owner_id uuid, endpoint text, p256dh text, auth text)
language sql
security definer
set search_path = public
as $$
  select ps.owner_id, ps.endpoint, ps.p256dh, ps.auth
  from push_subscriptions ps
  where exists (
    select 1 from profiles where id = auth.uid() and referred_by is null
  );
$$;

grant execute on function get_all_push_subscriptions() to authenticated;

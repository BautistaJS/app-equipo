-- 1) Solo el líder del equipo (el primero que se registró, sin referred_by)
--    puede editar la comisión por nivel / configuración global.
drop policy if exists "settings: cualquiera logueado puede editar" on settings;

create policy "settings: solo el líder edita"
  on settings for update
  to authenticated
  using (exists (select 1 from profiles where id = auth.uid() and referred_by is null));

-- 2) Notificaciones: alertas de clientes viejos sin calificar (las crea cada
--    usuario para sí mismo) y mensajes del líder a todo el equipo (se
--    insertan vía la función de abajo, no directo, porque cruza dueños).
create table if not exists notificaciones (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  tipo text not null check (tipo in ('cliente_viejo', 'admin')),
  titulo text not null,
  cuerpo text not null,
  cliente_id uuid references clientes(id) on delete cascade,
  from_nombre text,
  leido boolean not null default false,
  created_at timestamptz not null default now()
);

alter table notificaciones enable row level security;

create policy "notificaciones: solo el dueño"
  on notificaciones for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create index if not exists notificaciones_owner_idx on notificaciones(owner_id, leido);

-- 3) Mensaje del líder a todo el equipo: un aviso por cada perfil existente.
--    SECURITY DEFINER porque el líder no es dueño de las notificaciones de
--    los demás — esta función es el único camino permitido para escribir en
--    la bandeja de otro usuario, y solo funciona si quien llama es el líder.
create or replace function send_broadcast(p_titulo text, p_cuerpo text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_nombre text;
  caller_is_admin boolean;
begin
  select nombre, referred_by is null
    into caller_nombre, caller_is_admin
  from profiles
  where id = auth.uid();

  if not coalesce(caller_is_admin, false) then
    raise exception 'Solo el líder del equipo puede enviar mensajes a todo el equipo';
  end if;

  insert into notificaciones (owner_id, tipo, titulo, cuerpo, from_nombre)
  select id, 'admin', p_titulo, p_cuerpo, caller_nombre
  from profiles;
end;
$$;

grant execute on function send_broadcast(text, text) to authenticated;

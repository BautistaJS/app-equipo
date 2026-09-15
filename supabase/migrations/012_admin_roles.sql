-- Reemplaza "el líder es quien no tiene referred_by" por un rol de admin
-- explícito (profiles.is_admin), para poder nombrar admin a cualquiera del
-- equipo, no solo a quien se registró primero. El líder original arranca
-- como admin para no perder acceso.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

alter table profiles add column if not exists is_admin boolean not null default false;

update profiles set is_admin = true where referred_by is null;

-- ─── settings: ahora lo edita cualquier admin, no solo el líder ──────────
drop policy if exists "settings: solo el líder edita" on settings;

create policy "settings: solo un admin edita"
  on settings for update
  to authenticated
  using (exists (select 1 from profiles where id = auth.uid() and is_admin));

-- ─── send_broadcast: ahora lo puede usar cualquier admin ─────────────────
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
  select nombre, is_admin
    into caller_nombre, caller_is_admin
  from profiles
  where id = auth.uid();

  if not coalesce(caller_is_admin, false) then
    raise exception 'Solo un admin puede enviar mensajes a todo el equipo';
  end if;

  insert into notificaciones (owner_id, tipo, titulo, cuerpo, from_nombre)
  select id, 'admin', p_titulo, p_cuerpo, caller_nombre
  from profiles;
end;
$$;

-- ─── get_all_push_subscriptions: ídem, cualquier admin ───────────────────
create or replace function get_all_push_subscriptions()
returns table (owner_id uuid, endpoint text, p256dh text, auth text)
language sql
security definer
set search_path = public
as $$
  select ps.owner_id, ps.endpoint, ps.p256dh, ps.auth
  from push_subscriptions ps
  where exists (
    select 1 from profiles where id = auth.uid() and is_admin
  );
$$;

-- ─── set_admin: nombrar o sacar admin a otro usuario ─────────────────────
-- Solo un admin puede llamarla, y no se puede dejar el equipo sin ningún
-- admin (se bloquea si sos el último).
create or replace function set_admin(target_id uuid, make_admin boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_is_admin boolean;
  admin_count int;
begin
  select is_admin into caller_is_admin from profiles where id = auth.uid();
  if not coalesce(caller_is_admin, false) then
    raise exception 'Solo un admin puede cambiar permisos de administrador';
  end if;

  if not make_admin then
    select count(*) into admin_count from profiles where is_admin;
    if admin_count <= 1 then
      raise exception 'Tiene que quedar al menos un admin en el equipo';
    end if;
  end if;

  update profiles set is_admin = make_admin where id = target_id;
end;
$$;

grant execute on function set_admin(uuid, boolean) to authenticated;

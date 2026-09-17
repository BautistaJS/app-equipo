-- Color de firma personal, reacciones a mensajes del equipo, y aviso de
-- "racha en riesgo" (opt-in, corre a las 22hs ART). Pegar y correr en
-- Supabase: Dashboard > SQL Editor > New query.

-- ─── 1) Color de firma personal + opt-in de aviso de racha ───────────────
alter table profiles add column if not exists accent_color text;
alter table profiles add column if not exists streak_reminder boolean not null default false;

-- ─── 2) Reacciones a mensajes del historial de Admin ─────────────────────
create table if not exists broadcast_reacciones (
  broadcast_id uuid not null references broadcasts(id) on delete cascade,
  owner_id uuid not null references profiles(id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  primary key (broadcast_id, owner_id, emoji)
);

alter table broadcast_reacciones enable row level security;

drop policy if exists "reacciones: todos leen" on broadcast_reacciones;
create policy "reacciones: todos leen"
  on broadcast_reacciones for select
  to authenticated
  using (true);

drop policy if exists "reacciones: cada uno reacciona" on broadcast_reacciones;
create policy "reacciones: cada uno reacciona"
  on broadcast_reacciones for insert
  to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "reacciones: cada uno borra la suya" on broadcast_reacciones;
create policy "reacciones: cada uno borra la suya"
  on broadcast_reacciones for delete
  to authenticated
  using (owner_id = auth.uid());

-- ─── 3) Aviso de "racha en riesgo" (cron, mismo secreto que los demás) ───
alter table notificaciones drop constraint if exists notificaciones_tipo_check;
alter table notificaciones add constraint notificaciones_tipo_check
  check (tipo in ('cliente_viejo', 'admin', 'inactividad', 'celebracion', 'racha_riesgo'));

create or replace function scan_streak_risk_cron(p_secret text)
returns table(owner_id uuid, titulo text, cuerpo text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
begin
  select value into v_secret from app_secrets where key = 'cron_secret';
  if v_secret is null or p_secret is distinct from v_secret then
    raise exception 'unauthorized';
  end if;

  return query
  with candidatos as (
    select p.id as cand_id, p.nombre as cand_nombre
    from profiles p
    where p.streak_reminder = true
  ),
  actividad_hoy as (
    select x.owner_id as act_owner_id
    from (
      select owner_id, created_at from clientes
      union all select owner_id, created_at from finanzas
      union all select owner_id, created_at from ingresos
    ) x
    where x.created_at::date = current_date
  ),
  en_riesgo as (
    select c.cand_id as riesgo_id, c.cand_nombre as riesgo_nombre
    from candidatos c
    where not exists (select 1 from actividad_hoy a where a.act_owner_id = c.cand_id)
      and not exists (
        select 1 from notificaciones n
        where n.owner_id = c.cand_id and n.tipo = 'racha_riesgo' and n.created_at::date = current_date
      )
  ),
  nuevos as (
    insert into notificaciones as ntf (owner_id, tipo, titulo, cuerpo)
    select r.riesgo_id, 'racha_riesgo', 'No perdás la racha 🔥',
      r.riesgo_nombre || ', todavía no cargaste actividad hoy — sumá algo antes de que termine el día.'
    from en_riesgo r
    returning ntf.owner_id as ret_owner_id, ntf.titulo as ret_titulo, ntf.cuerpo as ret_cuerpo
  )
  select ret_owner_id, ret_titulo, ret_cuerpo from nuevos;
end;
$$;

revoke all on function scan_streak_risk_cron(text) from public;
grant execute on function scan_streak_risk_cron(text) to anon, authenticated;

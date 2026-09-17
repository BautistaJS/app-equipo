-- Ronda 3 de engagement:
--  1) La racha (y el aviso de "racha en riesgo") ahora también cuenta
--     invitados a presentación como actividad válida, no solo clientes,
--     finanzas e ingresos.
--  2) El aviso de "racha en riesgo" ahora menciona a un compañero que sí
--     cargó algo hoy, en vez de un mensaje genérico del sistema.
--  3) Feed de logros del equipo (cliente nuevo, récord de racha, insignia)
--     con reacciones — hoy las reacciones solo existían para mensajes de
--     Admin.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

-- ─── 1) team_activity_summary: sumar invitados_presentacion ──────────────
create or replace function team_activity_summary()
returns table(member_id uuid, nombre text, activity_date date)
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
  ),
  actividad as (
    select owner_id, created_at::date as d from clientes
    union
    select owner_id, created_at::date as d from finanzas
    union
    select owner_id, created_at::date as d from ingresos
    union
    select owner_id, created_at::date as d from invitados_presentacion
  )
  select distinct e.id, e.nombre, a.d
  from equipo e
  join actividad a on a.owner_id = e.id
  where a.d >= current_date - interval '90 days'
  order by e.nombre, a.d;
$$;

-- ─── 2) scan_streak_risk_cron: sumar invitados a la actividad de hoy, y
--        mencionar a un compañero que sí cargó algo ────────────────────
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
  activos_hoy as (
    select x.owner_id as act_owner_id, p.nombre as act_nombre
    from (
      select owner_id, created_at from clientes
      union all select owner_id, created_at from finanzas
      union all select owner_id, created_at from ingresos
      union all select owner_id, created_at from invitados_presentacion
    ) x
    join profiles p on p.id = x.owner_id
    where x.created_at::date = current_date
  ),
  en_riesgo as (
    select c.cand_id as riesgo_id, c.cand_nombre as riesgo_nombre
    from candidatos c
    where not exists (select 1 from activos_hoy a where a.act_owner_id = c.cand_id)
      and not exists (
        select 1 from notificaciones n
        where n.owner_id = c.cand_id and n.tipo = 'racha_riesgo' and n.created_at::date = current_date
      )
  ),
  con_compañero as (
    select
      r.riesgo_id,
      r.riesgo_nombre,
      (
        select a.act_nombre from activos_hoy a
        where a.act_owner_id <> r.riesgo_id
        order by random()
        limit 1
      ) as compañero
    from en_riesgo r
  ),
  nuevos as (
    insert into notificaciones as ntf (owner_id, tipo, titulo, cuerpo)
    select
      c.riesgo_id,
      'racha_riesgo',
      'No perdás la racha 🔥',
      case
        when c.compañero is not null then
          c.compañero || ' ya cargó algo hoy — vos todavía no, ' || c.riesgo_nombre || '. Sumá algo antes de que termine el día.'
        else
          c.riesgo_nombre || ', todavía no cargaste actividad hoy — sumá algo antes de que termine el día.'
      end
    from con_compañero c
    returning ntf.owner_id as ret_owner_id, ntf.titulo as ret_titulo, ntf.cuerpo as ret_cuerpo
  )
  select ret_owner_id, ret_titulo, ret_cuerpo from nuevos;
end;
$$;

-- ─── 3) Feed de logros del equipo + reacciones ────────────────────────────
create table if not exists eventos_equipo (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('cliente_nuevo', 'racha_record', 'insignia')),
  titulo text not null,
  cuerpo text not null,
  actor_nombre text not null,
  created_at timestamptz not null default now()
);

alter table eventos_equipo enable row level security;

drop policy if exists "eventos_equipo: todos leen" on eventos_equipo;
create policy "eventos_equipo: todos leen"
  on eventos_equipo for select
  to authenticated
  using (true);

-- Solo se inserta vía log_evento_equipo (security definer) — nadie inserta directo.

create or replace function log_evento_equipo(p_tipo text, p_titulo text, p_cuerpo text, p_actor_nombre text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;
  if p_tipo not in ('cliente_nuevo', 'racha_record', 'insignia') then
    raise exception 'Tipo de evento inválido';
  end if;

  insert into eventos_equipo (tipo, titulo, cuerpo, actor_nombre)
  values (p_tipo, p_titulo, p_cuerpo, p_actor_nombre);
end;
$$;

grant execute on function log_evento_equipo(text, text, text, text) to authenticated;

create table if not exists evento_reacciones (
  evento_id uuid not null references eventos_equipo(id) on delete cascade,
  owner_id uuid not null references profiles(id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  primary key (evento_id, owner_id, emoji)
);

alter table evento_reacciones enable row level security;

drop policy if exists "evento_reacciones: todos leen" on evento_reacciones;
create policy "evento_reacciones: todos leen"
  on evento_reacciones for select
  to authenticated
  using (true);

drop policy if exists "evento_reacciones: cada uno reacciona" on evento_reacciones;
create policy "evento_reacciones: cada uno reacciona"
  on evento_reacciones for insert
  to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "evento_reacciones: cada uno borra la suya" on evento_reacciones;
create policy "evento_reacciones: cada uno borra la suya"
  on evento_reacciones for delete
  to authenticated
  using (owner_id = auth.uid());

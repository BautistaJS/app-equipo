-- Dos funciones nuevas para el cron diario existente (0 12 * * * = 9am ART):
-- 1) Aniversario de equipo: aviso festivo a todos el día que alguien cumple
--    1 mes o N años desde que se unió.
-- 2) Pulso diario: un prompt para que cada uno cuente con un emoji cómo
--    viene su día, y una tabla donde se guarda la respuesta.
-- Nota sobre el horario: en el plan Hobby de Vercel los cron jobs corren a
-- una hora fija (no se puede variar el horario día a día sin más cron
-- slots) — este prompt sale bundleado en el mismo cron de las 9am, no a
-- una hora que cambia.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

alter table notificaciones drop constraint if exists notificaciones_tipo_check;
alter table notificaciones add constraint notificaciones_tipo_check
  check (tipo in ('cliente_viejo', 'admin', 'inactividad', 'celebracion', 'racha_riesgo', 'seguimiento_cliente', 'resumen_diario', 'aplauso', 'pulso_diario'));

-- ─── 1) Aniversario de equipo ──────────────────────────────────────────
create or replace function scan_aniversarios_cron(p_secret text)
returns table(owner_id uuid, titulo text, cuerpo text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  select value into v_secret from app_secrets where key = 'cron_secret';
  if v_secret is null or p_secret is distinct from v_secret then
    raise exception 'unauthorized';
  end if;

  return query
  with festejados as (
    select
      p.id as f_id,
      p.nombre as f_nombre,
      p.created_at::date as f_alta,
      extract(year from age(v_hoy, p.created_at::date))::int as f_anios
    from profiles p
    where
      -- 1 mes exacto
      (p.created_at::date + interval '1 month')::date = v_hoy
      or
      -- N años exactos (N >= 1), mismo mes y día
      (
        v_hoy > p.created_at::date
        and extract(month from p.created_at::date) = extract(month from v_hoy)
        and extract(day from p.created_at::date) = extract(day from v_hoy)
        and extract(year from age(v_hoy, p.created_at::date)) >= 1
      )
  ),
  mensajes as (
    select
      f_id,
      f_nombre,
      case
        when (f_alta + interval '1 month')::date = v_hoy then 'Hoy ' || f_nombre || ' cumple 1 mes en el equipo 🎉'
        when f_anios = 1 then 'Hoy ' || f_nombre || ' cumple 1 año en el equipo 🎉'
        else 'Hoy ' || f_nombre || ' cumple ' || f_anios || ' años en el equipo 🎉'
      end as m_cuerpo
    from festejados
  ),
  nuevos as (
    insert into notificaciones as ntf (owner_id, tipo, titulo, cuerpo)
    select p.id, 'celebracion', '🎂 Aniversario de equipo', m.m_cuerpo
    from mensajes m
    cross join profiles p
    returning ntf.owner_id as ret_owner_id, ntf.titulo as ret_titulo, ntf.cuerpo as ret_cuerpo
  )
  select ret_owner_id, ret_titulo, ret_cuerpo from nuevos;
end;
$$;

revoke all on function scan_aniversarios_cron(text) from public;
grant execute on function scan_aniversarios_cron(text) to anon, authenticated;

-- ─── 2) Pulso diario ───────────────────────────────────────────────────
create table if not exists pulso_diario (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  fecha date not null,
  emoji text not null check (emoji in ('🔥', '😅', '😴')),
  created_at timestamptz not null default now(),
  unique (owner_id, fecha)
);

alter table pulso_diario enable row level security;

drop policy if exists "pulso: todos leen" on pulso_diario;
create policy "pulso: todos leen"
  on pulso_diario for select
  to authenticated
  using (true);

drop policy if exists "pulso: cada uno responde el suyo" on pulso_diario;
create policy "pulso: cada uno responde el suyo"
  on pulso_diario for insert
  to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "pulso: cada uno corrige el suyo" on pulso_diario;
create policy "pulso: cada uno corrige el suyo"
  on pulso_diario for update
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create or replace function scan_pulso_diario_cron(p_secret text)
returns table(owner_id uuid, titulo text, cuerpo text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  select value into v_secret from app_secrets where key = 'cron_secret';
  if v_secret is null or p_secret is distinct from v_secret then
    raise exception 'unauthorized';
  end if;

  return query
  insert into notificaciones as ntf (owner_id, tipo, titulo, cuerpo)
  select p.id, 'pulso_diario', '💬 ¿Cómo va tu día?', 'Contale al equipo cómo la estás remando hoy — toca para responder'
  from profiles p
  where not exists (
    select 1 from notificaciones n
    where n.owner_id = p.id and n.tipo = 'pulso_diario'
      and (n.created_at at time zone 'America/Argentina/Buenos_Aires')::date = v_hoy
  )
  returning ntf.owner_id as ret_owner_id, ntf.titulo as ret_titulo, ntf.cuerpo as ret_cuerpo;
end;
$$;

revoke all on function scan_pulso_diario_cron(text) from public;
grant execute on function scan_pulso_diario_cron(text) to anon, authenticated;

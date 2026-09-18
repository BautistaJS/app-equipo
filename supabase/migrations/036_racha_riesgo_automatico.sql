-- El aviso de "racha en riesgo" dejó de ser opt-in (profiles.streak_reminder) —
-- ahora le llega automáticamente a cualquiera que tenía racha activa ayer
-- (osea, la pierde si hoy no carga nada), sin que nadie tenga que activar
-- nada primero.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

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
    select distinct p.id as cand_id, p.nombre as cand_nombre
    from profiles p
    join (
      select owner_id, created_at from clientes
      union all select owner_id, created_at from finanzas
      union all select owner_id, created_at from ingresos
      union all select owner_id, created_at from invitados_presentacion
    ) x on x.owner_id = p.id
    where x.created_at::date = current_date - interval '1 day'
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

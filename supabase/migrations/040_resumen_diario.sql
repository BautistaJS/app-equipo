-- "Tu día": push diario (9am ART, en el mismo cron que ya existe) con la
-- racha, la llamada grupal de hoy y los clientes por contactar. Una vez
-- por persona por día, solo si hay algo para decirle.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

alter table notificaciones drop constraint if exists notificaciones_tipo_check;
alter table notificaciones add constraint notificaciones_tipo_check
  check (tipo in ('cliente_viejo', 'admin', 'inactividad', 'celebracion', 'racha_riesgo', 'seguimiento_cliente', 'resumen_diario'));

create or replace function scan_resumen_diario_cron(p_secret text)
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
  with actividad_dias as (
    select distinct x.owner_id as a_owner, x.created_at::date as a_dia
    from (
      select owner_id, created_at from clientes
      union all select owner_id, created_at from finanzas
      union all select owner_id, created_at from ingresos
      union all select owner_id, created_at from invitados_presentacion
    ) x
    where x.created_at::date >= v_hoy - 120
  ),
  islas as (
    select a_owner, a_dia, a_dia - (row_number() over (partition by a_owner order by a_dia))::int as grp
    from actividad_dias
  ),
  rachas as (
    select i.a_owner as r_owner, count(*)::int as r_dias
    from islas i
    join (select a_owner, grp from islas where a_dia = v_hoy - 1) ayer
      on ayer.a_owner = i.a_owner and ayer.grp = i.grp
    group by i.a_owner
  ),
  pendientes as (
    select c.owner_id as p_owner,
           count(*)::int as p_total,
           count(*) filter (where c.fecha is not null and c.fecha < v_hoy - 15)::int as p_viejos
    from clientes c
    where c.calificado = false and c.inactivo = false
    group by c.owner_id
  ),
  llamada as (
    select to_char(e.fecha_hora at time zone 'America/Argentina/Buenos_Aires', 'HH24:MI') as l_hora, e.titulo as l_titulo
    from eventos_calendario e
    where (e.fecha_hora at time zone 'America/Argentina/Buenos_Aires')::date = v_hoy
    order by e.fecha_hora
    limit 1
  ),
  base as (
    select
      p.id as b_owner,
      split_part(p.nombre, ' ', 1) as b_nombre,
      coalesce(r.r_dias, 0) as b_racha,
      coalesce(pe.p_total, 0) as b_pend,
      coalesce(pe.p_viejos, 0) as b_viejos,
      (select l_hora from llamada) as b_hora,
      (select l_titulo from llamada) as b_llamada
    from profiles p
    left join rachas r on r.r_owner = p.id
    left join pendientes pe on pe.p_owner = p.id
    where not exists (
      select 1 from notificaciones n
      where n.owner_id = p.id and n.tipo = 'resumen_diario'
        and (n.created_at at time zone 'America/Argentina/Buenos_Aires')::date = v_hoy
    )
  ),
  con_contenido as (
    select b.*,
      array_remove(array[
        case when b.b_racha > 0 then '🔥 Racha de ' || b.b_racha || ' día' || case when b.b_racha = 1 then '' else 's' end || ' — cargá algo hoy para sumar' end,
        case when b.b_llamada is not null then '📞 Llamada grupal hoy a las ' || b.b_hora || ': ' || b.b_llamada end,
        case when b.b_pend > 0 then '📋 ' || b.b_pend || ' cliente' || case when b.b_pend = 1 then '' else 's' end || ' sin calificar'
          || case when b.b_viejos > 0 then ' (' || b.b_viejos || ' hace más de 15 días)' else '' end end
      ], null) as b_partes
    from base b
  ),
  nuevos as (
    insert into notificaciones as ntf (owner_id, tipo, titulo, cuerpo)
    select c.b_owner, 'resumen_diario', 'Tu día ☀️',
      c.b_nombre || ', ' || array_to_string(c.b_partes, ' · ')
    from con_contenido c
    where array_length(c.b_partes, 1) is not null
    returning ntf.owner_id as ret_owner_id, ntf.titulo as ret_titulo, ntf.cuerpo as ret_cuerpo
  )
  select ret_owner_id, ret_titulo, ret_cuerpo from nuevos;
end;
$$;

revoke all on function scan_resumen_diario_cron(text) from public;
grant execute on function scan_resumen_diario_cron(text) to anon, authenticated;

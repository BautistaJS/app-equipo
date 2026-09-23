-- Avisa a quien entra o sale del podio (top 3) del ranking general del mes.
-- Corre una vez por día en el mismo cron que el resto — compara el top 3 de
-- hoy contra el top 3 guardado de la última corrida y notifica solo las
-- diferencias (entra / sale), no cualquier movimiento de puesto dentro de
-- toda la tabla.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

alter table notificaciones drop constraint if exists notificaciones_tipo_check;
alter table notificaciones add constraint notificaciones_tipo_check
  check (tipo in ('cliente_viejo', 'admin', 'inactividad', 'celebracion', 'racha_riesgo', 'seguimiento_cliente', 'resumen_diario', 'aplauso', 'pulso_diario', 'ranking_podio'));

create table if not exists ranking_podio_ultimo (
  mes text not null,
  member_id uuid not null references profiles(id) on delete cascade,
  puesto int not null check (puesto in (1, 2, 3)),
  primary key (mes, member_id)
);
alter table ranking_podio_ultimo enable row level security;
-- Sin políticas: solo la toca la función de abajo (security definer).

create or replace function scan_ranking_podio_cron(p_secret text)
returns table(owner_id uuid, titulo text, cuerpo text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
  v_mes text := to_char(current_date, 'YYYY-MM');
begin
  select value into v_secret from app_secrets where key = 'cron_secret';
  if v_secret is null or p_secret is distinct from v_secret then
    raise exception 'unauthorized';
  end if;

  return query
  with top3 as (
    select tp.member_id, tp.nombre, row_number() over (order by tp.puntos desc, tp.nombre) as puesto
    from team_puntos_mes(v_mes) tp
    where tp.puntos > 0
    order by tp.puntos desc, tp.nombre
    limit 3
  ),
  entra as (
    -- Está en el top 3 de hoy pero no estaba en ese mismo puesto ayer.
    select a.member_id, a.puesto
    from top3 a
    where not exists (
      select 1 from ranking_podio_ultimo u
      where u.mes = v_mes and u.member_id = a.member_id and u.puesto = a.puesto
    )
  ),
  sale as (
    -- Estaba en el top 3 ayer pero hoy ya no está en ningún puesto del podio.
    select u.member_id
    from ranking_podio_ultimo u
    where u.mes = v_mes
      and not exists (select 1 from top3 a where a.member_id = u.member_id)
  ),
  avisos_entra as (
    insert into notificaciones as ntf (owner_id, tipo, titulo, cuerpo)
    select
      e.member_id,
      'ranking_podio',
      case e.puesto when 1 then '🥇 ¡Estás 1° en el ranking del mes!'
                    when 2 then '🥈 ¡Estás 2° en el ranking del mes!'
                    else '🥉 ¡Estás 3° en el ranking del mes!' end,
      'Seguí así para quedarte en el podio hasta fin de mes.'
    from entra e
    returning ntf.owner_id as ret_owner_id, ntf.titulo as ret_titulo, ntf.cuerpo as ret_cuerpo
  ),
  avisos_sale as (
    insert into notificaciones as ntf (owner_id, tipo, titulo, cuerpo)
    select
      s.member_id,
      'ranking_podio',
      '📉 Saliste del podio del ranking del mes',
      'Otro compañero te pasó — todavía estás a tiempo de volver a entrar.'
    from sale s
    returning ntf.owner_id as ret_owner_id, ntf.titulo as ret_titulo, ntf.cuerpo as ret_cuerpo
  )
  select * from avisos_entra
  union all
  select * from avisos_sale;

  delete from ranking_podio_ultimo where mes = v_mes;
  insert into ranking_podio_ultimo (mes, member_id, puesto)
  select tp.member_id, row_number() over (order by tp.puntos desc, tp.nombre)
  from team_puntos_mes(v_mes) tp
  where tp.puntos > 0
  order by tp.puntos desc, tp.nombre
  limit 3;
end;
$$;

revoke all on function scan_ranking_podio_cron(text) from public;
grant execute on function scan_ranking_podio_cron(text) to anon, authenticated;

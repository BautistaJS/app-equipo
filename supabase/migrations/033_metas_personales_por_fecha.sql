-- Las metas personales son de "afiliaciones" (clientes nuevos cargados),
-- no de calificados — cuentan por fecha de carga del mes, igual que la
-- meta de equipo "Clientes nuevos" (team_month_report ya usa fecha).
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

create or replace function team_metas_personales(target_month text)
returns table(member_id uuid, nombre text, avatar_url text, objetivo int, actual int)
language sql
security definer
set search_path = public
as $$
  select
    m.owner_id as member_id,
    p.nombre,
    p.avatar_url,
    m.objetivo,
    coalesce((
      select count(*) from clientes c
      where c.owner_id = m.owner_id and c.fecha is not null and to_char(c.fecha, 'YYYY-MM') = target_month
    ), 0)::int as actual
  from metas_personales m
  join profiles p on p.id = m.owner_id
  where m.mes = target_month and m.visible = true
  order by actual desc, p.nombre;
$$;

grant execute on function team_metas_personales(text) to authenticated;

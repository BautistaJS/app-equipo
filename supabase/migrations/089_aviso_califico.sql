-- Aviso cuando un cliente tuyo llega a la meta de spread (US$15, 25 o 35 según lo depositado).
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query > Run.

create table if not exists exness_calificados (
  owner_id uuid not null references profiles(id) on delete cascade,
  client_uid text not null,
  avisado timestamptz not null default now(),
  primary key (owner_id, client_uid)
);
alter table exness_calificados enable row level security;

-- Tus clientes (no los del equipo) que ya llegaron a la meta, según lo que te pagó Exness.
create or replace function exness_clientes_en_meta()
returns table(owner_id uuid, client_uid text, cuenta text, reward numeric, meta int)
language sql
security definer
set search_path = public
stable
as $$
  select distinct on (r.owner_id, u.client_uid)
    r.owner_id, u.client_uid, r.cuenta, u.reward_usd,
    case when r.neto_acumulado >= 1000 then 35 when r.neto_acumulado >= 600 then 25 else 15 end
  from revolution_cuentas r
  join exness_cuentas x on x.cuenta = r.cuenta
  join exness_uids u on u.client_uid = x.client_uid
  where r.origen is distinct from 'Cliente de otro partner'
    and r.usuario_unico ilike 'verdadera'
    and r.neto_acumulado >= 100
    and u.reward_usd >= case when r.neto_acumulado >= 1000 then 35 when r.neto_acumulado >= 600 then 25 else 15 end
  order by r.owner_id, u.client_uid, r.neto_acumulado desc;
$$;
revoke all on function exness_clientes_en_meta() from public, anon, authenticated;

create or replace function exness_avisar_calificados(p_secret text)
returns table(owner_id uuid, titulo text, cuerpo text)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  if p_secret is distinct from (select value from app_secrets where key = 'cron_secret') then
    raise exception 'unauthorized';
  end if;

  return query
  with nuevos as (
    insert into exness_calificados (owner_id, client_uid)
    select m.owner_id, m.client_uid from exness_clientes_en_meta() m
    on conflict do nothing
    returning owner_id, client_uid
  ),
  datos as (
    select m.owner_id, m.cuenta, f.id as cliente_id,
      coalesce(f.nombre, 'Cuenta ' || m.cuenta) || ' calificó' as titulo,
      'US$' || replace(to_char(m.reward, 'FM999999990.00'), '.', ',') || ' de US$' || m.meta
        || ',00 de beneficio acumulado · Cuenta ' || m.cuenta as cuerpo
    from nuevos n
    join exness_clientes_en_meta() m on m.owner_id = n.owner_id and m.client_uid = n.client_uid
    left join lateral (
      select c.id, c.nombre from clientes c
      join exness_cuentas x on x.cuenta = trim(c.cuenta)
      where c.owner_id = m.owner_id and x.client_uid = m.client_uid
      order by c.created_at limit 1
    ) f on true
  ),
  ev as (
    insert into exness_eventos (owner_id, cliente_id, cuenta, tipo, titulo, detalle)
    select d.owner_id, d.cliente_id, d.cuenta, 'califico', d.titulo, d.titulo || ': ' || d.cuerpo from datos d
  ),
  noti as (
    insert into notificaciones (owner_id, tipo, titulo, cuerpo, cliente_id)
    select d.owner_id, 'exness', d.titulo, d.cuerpo, d.cliente_id from datos d
  )
  select d.owner_id, d.titulo, d.cuerpo from datos d;
end;
$$;
revoke all on function exness_avisar_calificados(text) from public;
grant execute on function exness_avisar_calificados(text) to anon, authenticated;

-- Los que ya habían calificado antes de hoy quedan anotados, para no avisarte de todos juntos.
insert into exness_calificados (owner_id, client_uid)
select owner_id, client_uid from exness_clientes_en_meta()
on conflict do nothing;

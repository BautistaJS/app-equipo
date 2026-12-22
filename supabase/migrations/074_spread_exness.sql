-- Ranking de spread: lo que Exness te paga por cada cliente (la API trae el mes actual y el anterior),
-- y la comisión (CPA) calculada por Revolution en el corte.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query > Run.

alter table revolution_cuentas add column if not exists comision_mes numeric not null default 0;

create table if not exists exness_rewards (
  client_uid text not null,
  mes text not null,
  reward_usd numeric not null default 0,
  lotes numeric not null default 0,
  primary key (client_uid, mes)
);
alter table exness_rewards enable row level security;

-- p_rows: [{cuenta, uid, mes, reward, lotes}]. Reemplaza los meses que vienen en el reporte.
create or replace function exness_guardar_rewards(p_secret text, p_rows jsonb)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
  v_filas int;
begin
  select value into v_secret from app_secrets where key = 'cron_secret';
  if v_secret is null or p_secret is distinct from v_secret then
    raise exception 'unauthorized';
  end if;

  drop table if exists t_rw;
  create temp table t_rw as
    select coalesce(
             nullif(trim(r->>'uid'), ''),
             (select x.client_uid from exness_cuentas x where x.cuenta = trim(r->>'cuenta') limit 1),
             'cta:' || trim(r->>'cuenta')
           ) as uid,
           r->>'mes' as mes,
           sum(coalesce((r->>'reward')::numeric, 0)) as reward,
           sum(coalesce((r->>'lotes')::numeric, 0)) as lotes
    from jsonb_array_elements(p_rows) r
    where coalesce(r->>'mes', '') <> ''
    group by 1, 2;

  delete from exness_rewards where mes in (select mes from t_rw);
  insert into exness_rewards (client_uid, mes, reward_usd, lotes)
    select uid, mes, reward, lotes from t_rw;
  get diagnostics v_filas = row_count;
  drop table t_rw;
  return v_filas;
end;
$$;
revoke all on function exness_guardar_rewards(text, jsonb) from public;
grant execute on function exness_guardar_rewards(text, jsonb) to anon, authenticated;

-- Quién más spread dio en un mes ('YYYY-MM'): tus clientes por nombre; el administrador ve además los que no cargó.
create or replace function exness_ranking_spread(p_mes text)
returns table(client_uid text, cliente_id uuid, nombre text, reward_usd numeric, lotes numeric)
language sql
security definer
set search_path = public
stable
as $$
  select r.client_uid, c.id, c.nombre, r.reward_usd, r.lotes
  from exness_rewards r
  left join lateral (
    select cl.id, cl.nombre
    from clientes cl
    join exness_cuentas x on x.cuenta = trim(cl.cuenta)
    where x.client_uid = r.client_uid and cl.owner_id = auth.uid()
    order by cl.created_at
    limit 1
  ) c on true
  where r.mes = p_mes and r.reward_usd > 0
    and (c.id is not null or auth.uid() = (select id from profiles where is_admin order by created_at limit 1))
  order by r.reward_usd desc
  limit 200;
$$;
revoke all on function exness_ranking_spread(text) from public;
grant execute on function exness_ranking_spread(text) to authenticated;

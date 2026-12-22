-- El ranking de spread muestra también cuándo operó por última vez cada cliente.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query > Run.

drop function if exists exness_ranking_spread(text);

create or replace function exness_ranking_spread(p_mes text)
returns table(client_uid text, cliente_id uuid, nombre text, reward_usd numeric, lotes numeric, ultima_operacion date)
language sql
security definer
set search_path = public
stable
as $$
  select r.client_uid, c.id, c.nombre, r.reward_usd, r.lotes,
    (select max(x.ultima_operacion) from exness_cuentas x where x.client_uid = r.client_uid)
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

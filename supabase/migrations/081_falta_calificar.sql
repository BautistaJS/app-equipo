-- Falta calificar: el avance de cada cuenta sale de lo que gana el partner según Exness (se actualiza cada hora),
-- con las metas de spread de 100 a 599 → US$15, de 600 a 999 → US$25, desde 1.000 → US$35.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query > Run.

alter table exness_uids add column if not exists reward_usd numeric;

-- p_rows: [{uid, reward}] con lo que Exness le pagó al partner por cada cliente (acumulado).
create or replace function exness_guardar_acumulado(p_secret text, p_rows jsonb)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_n int;
begin
  if p_secret is distinct from (select value from app_secrets where key = 'cron_secret') then
    raise exception 'unauthorized';
  end if;
  update exness_uids u set reward_usd = (r->>'reward')::numeric
  from jsonb_array_elements(p_rows) r
  where u.client_uid = r->>'uid';
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function exness_guardar_acumulado(text, jsonb) from public;
grant execute on function exness_guardar_acumulado(text, jsonb) to anon, authenticated;

-- Lo que lleva ganado cada una de tus cuentas del corte de Revolution, según Exness.
create or replace function exness_acumulado_cuentas()
returns table(cuenta text, reward_usd numeric)
language sql
security definer
set search_path = public
stable
as $$
  select r.cuenta, max(u.reward_usd)
  from revolution_cuentas r
  join exness_cuentas x on x.cuenta = r.cuenta
  join exness_uids u on u.client_uid = x.client_uid
  where r.owner_id = auth.uid() and u.reward_usd is not null
  group by r.cuenta;
$$;
revoke all on function exness_acumulado_cuentas() from public;
grant execute on function exness_acumulado_cuentas() to authenticated;

drop function if exists revolution_guardar(text, jsonb);

-- Guarda el corte y, si es uno nuevo, avisa cuántas cuentas están cerca de calificar o sin fondear.
create or replace function revolution_guardar(p_secret text, p_rows jsonb)
returns table(owner_id uuid, titulo text, cuerpo text)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_secret text;
  v_owner uuid;
  v_n int;
  v_corte_antes date;
  v_corte date;
  v_cerca int;
  v_sin int;
begin
  select value into v_secret from app_secrets where key = 'cron_secret';
  if v_secret is null or p_secret is distinct from v_secret then
    raise exception 'unauthorized';
  end if;
  select id into v_owner from profiles where is_admin order by created_at limit 1;
  if v_owner is null then raise exception 'no hay administrador'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then raise exception 'corte vacío'; end if;

  select s.corte into v_corte_antes from revolution_sync_estado s where s.id = 1;

  delete from revolution_cuentas c where c.owner_id = v_owner;
  insert into revolution_cuentas
    select * from jsonb_populate_recordset(
      null::revolution_cuentas,
      (select jsonb_agg(r || jsonb_build_object('owner_id', v_owner)) from jsonb_array_elements(p_rows) r)
    );
  get diagnostics v_n = row_count;
  select max(c.corte) into v_corte from revolution_cuentas c where c.owner_id = v_owner;

  insert into revolution_sync_estado (id, ultima, cuentas, corte, error)
  values (1, now(), v_n, v_corte, null)
  on conflict (id) do update set ultima = excluded.ultima, cuentas = excluded.cuentas, corte = excluded.corte, error = null;

  -- Solo cuando entra un corte nuevo.
  if v_corte_antes is distinct from v_corte then
    select count(*) into v_cerca
    from (
      select coalesce(u.reward_usd, c.spread_acumulado * 0.2) as prog,
        case when c.neto_acumulado >= 1000 then 35 when c.neto_acumulado >= 600 then 25
             when c.neto_acumulado >= 100 then 15 end as meta
      from revolution_cuentas c
      left join lateral (
        select max(uu.reward_usd) as reward_usd
        from exness_cuentas x join exness_uids uu on uu.client_uid = x.client_uid
        where x.cuenta = c.cuenta
      ) u on true
      where c.owner_id = v_owner
        and c.usuario_unico ilike 'verdadera' and c.estado ilike 'pendiente%'
        and coalesce(c.neto_acumulado, 0) >= 100
    ) b
    where meta is not null and prog >= meta * 0.4 and prog < meta;

    -- Partners (y vos) que llevan más de 20 días sin traer un cliente nuevo.
    select count(*) into v_sin
    from (
      select case when c.origen = 'Cliente de otro partner' then coalesce(c.partner_origen, 'Sin partner') else 'yo' end as quien,
             max(c.primer_deposito) as ultimo
      from revolution_cuentas c
      where c.owner_id = v_owner and c.usuario_unico not ilike 'falsa%' and c.primer_deposito is not null
        and c.origen is distinct from 'Bono personal'
      group by 1
    ) p
    where ultimo < current_date - 20;

    if v_cerca > 0 then
      insert into notificaciones (owner_id, tipo, titulo, cuerpo)
      values (v_owner, 'exness', 'Cuentas cerca de calificar',
        v_cerca || (case when v_cerca = 1 then ' cuenta está' else ' cuentas están' end) || ' cerca de calificar. Mirá Equipo y escribiles.');
      return query select v_owner, 'Cuentas cerca de calificar'::text,
        (v_cerca || (case when v_cerca = 1 then ' cuenta está' else ' cuentas están' end) || ' cerca de calificar. Mirá Equipo y escribiles.')::text;
    end if;
    if v_sin > 0 then
      insert into notificaciones (owner_id, tipo, titulo, cuerpo)
      values (v_owner, 'exness', 'Partners sin traer clientes',
        v_sin || (case when v_sin = 1 then ' partner no trae' else ' partners no traen' end) || ' clientes hace más de 20 días. Mirá Equipo y escribiles.');
      return query select v_owner, 'Partners sin traer clientes'::text,
        (v_sin || (case when v_sin = 1 then ' partner no trae' else ' partners no traen' end) || ' clientes hace más de 20 días. Mirá Equipo y escribiles.')::text;
    end if;
  end if;
  return;
end;
$$;
revoke all on function revolution_guardar(text, jsonb) from public;
grant execute on function revolution_guardar(text, jsonb) to anon, authenticated;

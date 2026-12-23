-- Reportes: resumen del mes (con embudo) y calidad por partner, más una foto mensual para poder comparar.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query > Run.

-- Cómo terminó cada cuenta en cada mes (la sincronización pisa la del mes en curso hasta que el mes cierra).
create table if not exists exness_foto (
  mes text not null,
  cuenta text not null,
  rango_saldo int,
  ultima_operacion date,
  reward_usd numeric,
  primary key (mes, cuenta)
);
alter table exness_foto enable row level security;

create table if not exists revolution_foto (
  owner_id uuid not null references profiles(id) on delete cascade,
  mes text not null,
  cpa_usd numeric not null default 0,
  primary key (owner_id, mes)
);
alter table revolution_foto enable row level security;

create or replace function reporte_guardar_foto(p_secret text)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_mes text := to_char(now() at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM');
  v_n int;
begin
  if p_secret is distinct from (select value from app_secrets where key = 'cron_secret') then
    raise exception 'unauthorized';
  end if;
  insert into exness_foto (mes, cuenta, rango_saldo, ultima_operacion, reward_usd)
    select v_mes, x.cuenta, u.rango_saldo, x.ultima_operacion, u.reward_usd
    from exness_cuentas x
    join exness_uids u on u.client_uid = x.client_uid
  on conflict (mes, cuenta) do update
    set rango_saldo = excluded.rango_saldo, ultima_operacion = excluded.ultima_operacion, reward_usd = excluded.reward_usd;
  get diagnostics v_n = row_count;
  -- El mes del CPA es el del corte, no el de hoy (el corte llega con unos días de atraso).
  insert into revolution_foto (owner_id, mes, cpa_usd)
    select r.owner_id, to_char(r.corte, 'YYYY-MM'), sum(r.comision_mes)
    from revolution_cuentas r
    where r.corte is not null
    group by r.owner_id, to_char(r.corte, 'YYYY-MM')
  on conflict (owner_id, mes) do update set cpa_usd = excluded.cpa_usd;
  return v_n;
end;
$$;
revoke all on function reporte_guardar_foto(text) from public;
grant execute on function reporte_guardar_foto(text) to anon, authenticated;

-- Todo lo que necesitan los reportes, en un solo JSON (así no se corta en 1000 filas). Solo el administrador.
create or replace function reporte_datos()
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select case when auth.uid() = (select id from profiles where is_admin order by created_at limit 1) then
    jsonb_build_object(
      'spread', coalesce((
        select jsonb_agg(s) from (
          select mes, sum(reward_usd) as usd, sum(lotes) as lotes, count(*) filter (where reward_usd > 0) as clientes
          from exness_rewards group by mes
        ) s), '[]'::jsonb),
      'clientes', coalesce((
        select jsonb_agg(c) from (
          select u.registro, u.ftd, u.ftt, max(x.ultima_operacion) as ultima,
            coalesce(bool_or(r.estado ilike 'cpa%'), false) as califico
          from exness_uids u
          left join exness_cuentas x on x.client_uid = u.client_uid
          left join revolution_cuentas r on r.cuenta = x.cuenta and r.owner_id = auth.uid()
          group by u.client_uid, u.registro, u.ftd, u.ftt
        ) c), '[]'::jsonb),
      'saldos', coalesce((
        select jsonb_object_agg(r.cuenta, u.rango_saldo)
        from revolution_cuentas r
        join exness_cuentas x on x.cuenta = r.cuenta
        join exness_uids u on u.client_uid = x.client_uid
        where r.owner_id = auth.uid() and u.rango_saldo is not null), '{}'::jsonb),
      'dejaron', coalesce((
        select jsonb_object_agg(d.mes, d.n) from (
          select to_char(created_at at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM') as mes, count(*) as n
          from exness_eventos where titulo = 'Dejó de operar' and owner_id = auth.uid() group by 1
        ) d), '{}'::jsonb),
      'quemadas', coalesce((
        select jsonb_object_agg(q.mes, q.n) from (
          select f.mes, count(*) as n
          from exness_foto f
          join revolution_cuentas r on r.cuenta = f.cuenta and r.owner_id = auth.uid()
          where f.rango_saldo <= 1 and coalesce(r.neto_acumulado, 0) >= 100 and r.usuario_unico ilike 'verdadera'
          group by f.mes
        ) q), '{}'::jsonb),
      'cpa', coalesce((select jsonb_object_agg(mes, cpa_usd) from revolution_foto where owner_id = auth.uid()), '{}'::jsonb)
    )
  end;
$$;
revoke all on function reporte_datos() from public;
grant execute on function reporte_datos() to authenticated;

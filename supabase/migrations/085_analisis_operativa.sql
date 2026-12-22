-- Análisis de por qué se queman las cuentas: resumen de las operaciones del último mes por cuenta
-- (tamaño, frecuencia, duración, instrumentos), cruzado con el saldo y el depósito de cada cliente.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query > Run.

create table if not exists exness_operativa (
  cuenta text primary key,
  ops int not null,
  lotes numeric not null,
  lote_prom numeric not null,
  lote_max numeric not null,
  min_prom numeric,
  dias_activos int not null,
  simbolos jsonb not null default '{}'::jsonb,
  primera date,
  ultima date,
  actualizado timestamptz not null default now()
);
alter table exness_operativa enable row level security;

-- Reemplaza todo el resumen por el nuevo.
create or replace function exness_guardar_operativa(p_secret text, p_rows jsonb)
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
  delete from exness_operativa where true;
  insert into exness_operativa (cuenta, ops, lotes, lote_prom, lote_max, min_prom, dias_activos, simbolos, primera, ultima)
    select cuenta, ops, lotes, lote_prom, lote_max, min_prom, dias_activos, coalesce(simbolos, '{}'::jsonb), primera, ultima
    from jsonb_populate_recordset(null::exness_operativa, p_rows);
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function exness_guardar_operativa(text, jsonb) from public;
grant execute on function exness_guardar_operativa(text, jsonb) to anon, authenticated;

-- Tus cuentas únicas con US$100 o más de neto que operaron en el último mes, con su saldo actual y cómo operan.
create or replace function exness_analisis_cuentas()
returns table(cuenta text, neto numeric, rango_saldo int, primer_deposito date, ops int, lotes numeric, lote_prom numeric,
  lote_max numeric, min_prom numeric, dias_activos int, simbolos jsonb, ultima date, actualizado timestamptz)
language sql
security definer
set search_path = public
stable
as $$
  select r.cuenta, r.neto_acumulado, (select max(u.rango_saldo) from exness_cuentas x join exness_uids u on u.client_uid = x.client_uid where x.cuenta = r.cuenta),
    r.primer_deposito, o.ops, o.lotes, o.lote_prom, o.lote_max, o.min_prom, o.dias_activos, o.simbolos, o.ultima, o.actualizado
  from revolution_cuentas r
  join exness_operativa o on o.cuenta = r.cuenta
  where r.owner_id = auth.uid()
    and r.origen = 'Cuenta propia / Directa'
    and r.usuario_unico ilike 'verdadera'
    and coalesce(r.neto_acumulado, 0) >= 100;
$$;
revoke all on function exness_analisis_cuentas() from public;
grant execute on function exness_analisis_cuentas() to authenticated;

-- Datos de referencia sincronizados desde la API de partners de Exness
-- (última operación, volumen y comisión real pagada) — se cruzan por
-- número de cuenta (clientes.cuenta) y se muestran al lado del cálculo
-- propio, sin reemplazarlo.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

alter table clientes add column if not exists exness_ultima_operacion date;
alter table clientes add column if not exists exness_volumen_lotes numeric;
alter table clientes add column if not exists exness_comision_usd numeric;
alter table clientes add column if not exists exness_sync_at timestamptz;

-- p_rows: jsonb array de {cuenta, ultima_operacion, volumen_lotes, comision_usd}.
-- Actualiza en un solo UPDATE, cruzando por cuenta (de cualquier dueño —
-- por eso SECURITY DEFINER, igual que los demás crons con CRON_SECRET).
create or replace function sync_exness_clientes_cron(p_secret text, p_rows jsonb)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
  v_count int;
begin
  select value into v_secret from app_secrets where key = 'cron_secret';
  if v_secret is null or p_secret is distinct from v_secret then
    raise exception 'unauthorized';
  end if;

  with datos as (
    select
      trim(r->>'cuenta') as cuenta,
      nullif(r->>'ultima_operacion', '')::date as ultima_operacion,
      nullif(r->>'volumen_lotes', '')::numeric as volumen_lotes,
      nullif(r->>'comision_usd', '')::numeric as comision_usd
    from jsonb_array_elements(p_rows) as r
    where coalesce(r->>'cuenta', '') <> ''
  )
  update clientes c
  set
    exness_ultima_operacion = d.ultima_operacion,
    exness_volumen_lotes = d.volumen_lotes,
    exness_comision_usd = d.comision_usd,
    exness_sync_at = now()
  from datos d
  where trim(c.cuenta) = d.cuenta;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function sync_exness_clientes_cron(text, jsonb) from public;
grant execute on function sync_exness_clientes_cron(text, jsonb) to anon, authenticated;

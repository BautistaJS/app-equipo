-- Cuentas quemadas: tus cuentas únicas con US$100 o más de neto (Revolution) y el rango de saldo que informa Exness.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query > Run.

create or replace function exness_cuentas_saldo()
returns table(cuenta text, neto numeric, primer_deposito date, rango_saldo int, rango_deposito int,
  ultima_operacion date, cliente_id uuid, nombre text, estado text)
language sql
security definer
set search_path = public
stable
as $$
  select r.cuenta, r.neto_acumulado, r.primer_deposito, max(u.rango_saldo), max(u.rango_deposito),
    max(x2.ultima_operacion), (array_agg(c.id))[1], (array_agg(c.nombre))[1], r.estado
  from revolution_cuentas r
  join exness_cuentas x on x.cuenta = r.cuenta
  join exness_uids u on u.client_uid = x.client_uid
  left join exness_cuentas x2 on x2.client_uid = x.client_uid
  left join clientes c on c.owner_id = auth.uid() and trim(c.cuenta) = r.cuenta
  where r.owner_id = auth.uid()
    and r.origen = 'Cuenta propia / Directa'
    and r.usuario_unico ilike 'verdadera'
    and coalesce(r.neto_acumulado, 0) >= 100
    and u.rango_saldo is not null
  group by r.cuenta, r.neto_acumulado, r.primer_deposito, r.estado;
$$;
revoke all on function exness_cuentas_saldo() from public;
grant execute on function exness_cuentas_saldo() to authenticated;

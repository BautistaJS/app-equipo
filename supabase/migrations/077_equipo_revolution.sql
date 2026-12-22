-- Equipo: cuentas cerca de calificar (el 20% del spread acumulado llegó al 40% de la meta: 300→US$15, 600→US$25,
-- 1.000→US$35, 3.000→US$45) y sin fondear hace más de 20 días,
-- con aviso cuando entra un corte nuevo, y el WhatsApp de cada partner para mandarle el mensaje.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query > Run.

alter table revolution_cuentas add column if not exists ultimo_fondeo date;

create table if not exists partner_contactos (
  owner_id uuid not null references profiles(id) on delete cascade,
  partner text not null,
  whatsapp text,
  primary key (owner_id, partner)
);
alter table partner_contactos enable row level security;
drop policy if exists "partner_contactos: solo el dueño" on partner_contactos;
create policy "partner_contactos: solo el dueño" on partner_contactos for all to authenticated
  using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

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
    with base as (
      select c.*,
        case when coalesce(c.neto_acumulado, 0) >= 3000 then 45 when c.neto_acumulado >= 1000 then 35
             when c.neto_acumulado >= 600 then 25 when c.neto_acumulado >= 300 then 15 end as meta,
        c.spread_acumulado * 0.2 as prog
      from revolution_cuentas c
      where c.owner_id = v_owner
        and c.usuario_unico ilike 'verdadera' and c.estado ilike 'pendiente%'
        and coalesce(c.neto_acumulado, 0) >= 100
    )
    select
      count(*) filter (where meta is not null and prog >= meta * 0.4 and prog < meta),
      count(*) filter (where not (meta is not null and prog >= meta * 0.4)
                         and coalesce(ultimo_fondeo, primer_deposito) < current_date - 20)
    into v_cerca, v_sin
    from base;

    if v_cerca > 0 then
      insert into notificaciones (owner_id, tipo, titulo, cuerpo)
      values (v_owner, 'exness', 'Cuentas cerca de calificar',
        v_cerca || (case when v_cerca = 1 then ' cuenta está' else ' cuentas están' end) || ' cerca de calificar. Mirá Equipo y escribiles.');
      return query select v_owner, 'Cuentas cerca de calificar'::text,
        (v_cerca || (case when v_cerca = 1 then ' cuenta está' else ' cuentas están' end) || ' cerca de calificar. Mirá Equipo y escribiles.')::text;
    end if;
    if v_sin > 0 then
      insert into notificaciones (owner_id, tipo, titulo, cuerpo)
      values (v_owner, 'exness', 'Cuentas sin fondear',
        v_sin || (case when v_sin = 1 then ' cuenta no fondea' else ' cuentas no fondean' end) || ' hace más de 20 días. Mirá Equipo y escribiles.');
      return query select v_owner, 'Cuentas sin fondear'::text,
        (v_sin || (case when v_sin = 1 then ' cuenta no fondea' else ' cuentas no fondean' end) || ' hace más de 20 días. Mirá Equipo y escribiles.')::text;
    end if;
  end if;
  return;
end;
$$;
revoke all on function revolution_guardar(text, jsonb) from public;
grant execute on function revolution_guardar(text, jsonb) to anon, authenticated;

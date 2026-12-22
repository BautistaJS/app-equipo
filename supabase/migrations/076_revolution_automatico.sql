-- Revolution automático: el servidor baja el corte solo, dos veces por día, y lo guarda para el administrador.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query > Run.

create table if not exists revolution_sync_estado (
  id int primary key default 1 check (id = 1),
  ultima timestamptz,
  cuentas int,
  corte date,
  error text
);
alter table revolution_sync_estado enable row level security;
drop policy if exists "revolution_sync_estado: lectura" on revolution_sync_estado;
create policy "revolution_sync_estado: lectura" on revolution_sync_estado for select to authenticated using (true);

-- Reemplaza el corte del primer administrador (la cuenta de Revolution es la suya).
create or replace function revolution_guardar(p_secret text, p_rows jsonb)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
  v_owner uuid;
  v_n int;
begin
  select value into v_secret from app_secrets where key = 'cron_secret';
  if v_secret is null or p_secret is distinct from v_secret then
    raise exception 'unauthorized';
  end if;
  select id into v_owner from profiles where is_admin order by created_at limit 1;
  if v_owner is null then raise exception 'no hay administrador'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then raise exception 'corte vacío'; end if;

  delete from revolution_cuentas where owner_id = v_owner;
  insert into revolution_cuentas
    select * from jsonb_populate_recordset(
      null::revolution_cuentas,
      (select jsonb_agg(r || jsonb_build_object('owner_id', v_owner)) from jsonb_array_elements(p_rows) r)
    );
  get diagnostics v_n = row_count;

  insert into revolution_sync_estado (id, ultima, cuentas, corte, error)
  values (1, now(), v_n, (select max(corte) from revolution_cuentas where owner_id = v_owner), null)
  on conflict (id) do update set ultima = excluded.ultima, cuentas = excluded.cuentas, corte = excluded.corte, error = null;
  return v_n;
end;
$$;

create or replace function revolution_registrar_error(p_secret text, p_error text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_secret is distinct from (select value from app_secrets where key = 'cron_secret') then
    raise exception 'unauthorized';
  end if;
  insert into revolution_sync_estado (id, error) values (1, left(p_error, 500))
  on conflict (id) do update set error = excluded.error;
end;
$$;

revoke all on function revolution_guardar(text, jsonb) from public;
grant execute on function revolution_guardar(text, jsonb) to anon, authenticated;
revoke all on function revolution_registrar_error(text, text) from public;
grant execute on function revolution_registrar_error(text, text) to anon, authenticated;

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'revolution-dos-veces-por-dia',
  '30 11,23 * * *',
  $$
  select net.http_get(
    url := 'https://app-equipo-three.vercel.app/api/revolution/sync',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select value from app_secrets where key = 'cron_secret')),
    timeout_milliseconds := 120000
  );
  $$
);

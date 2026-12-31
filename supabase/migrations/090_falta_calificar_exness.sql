-- Falta calificar sale de Exness (spread) y no de Revolution. Reemplaza a la 089: corré solo esta.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query > Run.

create table if not exists exness_calificados (
  owner_id uuid not null references profiles(id) on delete cascade,
  client_uid text not null,
  avisado timestamptz not null default now(),
  primary key (owner_id, client_uid)
);
alter table exness_calificados enable row level security;

-- El fondeo de la ficha es texto ("300", "US$ 1.000", "300,50").
create or replace function monto_texto(t text)
returns numeric
language sql
immutable
as $$
  select case when v ~ '^[0-9]+(\.[0-9]+)?$' then v::numeric end
  from (select replace(regexp_replace(regexp_replace(coalesce(t, ''), '[^0-9.,]', '', 'g'), '\.(?=[0-9]{3}([.,]|$))', '', 'g'), ',', '.') as v) s;
$$;

-- Clientes con depósito de un usuario y lo que lleva ganado con cada uno. Son los cargados en su pestaña Clientes;
-- el administrador ve además los nuevos que nadie cargó. La meta sale del fondeo anotado y, si no está, del rango
-- de depósito de Exness (5 = 1.000 a 5.000, 6 = más), y queda marcada como estimada.
create or replace function exness_base_calificar(p_owner uuid)
returns table(client_uid text, cliente_id uuid, nombre text, cuenta text, cuentas text[], creada date, ultima date,
  fondeo numeric, rango_deposito int, reward numeric, meta int, estimada boolean)
language sql
security definer
set search_path = public
stable
as $$
  with porcliente as (
    select x.client_uid,
      array_agg(x.cuenta order by x.ultima_operacion desc nulls last, x.creada desc nulls last) as cuentas,
      min(x.creada) as creada, max(x.ultima_operacion) as ultima
    from exness_cuentas x
    group by x.client_uid
  )
  select u.client_uid, f.id, f.nombre, coalesce(f.cuenta, p.cuentas[1]), p.cuentas, p.creada, p.ultima,
    f.fondeo, u.rango_deposito, coalesce(u.reward_usd, 0),
    case
      when f.fondeo >= 1000 then 35 when f.fondeo >= 600 then 25 when f.fondeo is not null then 15
      when u.rango_deposito >= 5 then 35 else 15
    end,
    f.fondeo is null
  from exness_uids u
  join porcliente p on p.client_uid = u.client_uid
  left join lateral (
    select c.id, c.nombre, trim(c.cuenta) as cuenta, monto_texto(c.fondeo) as fondeo, c.calificado
    from clientes c
    join exness_cuentas x on x.cuenta = trim(c.cuenta)
    where c.owner_id = p_owner and x.client_uid = u.client_uid
    order by monto_texto(c.fondeo) desc nulls last, c.created_at
    limit 1
  ) f on true
  where u.ftd
    and (f.fondeo >= 100 or (f.fondeo is null and coalesce(u.rango_deposito, 3) >= 3))
    and coalesce(f.calificado, false) = false
    and (
      f.id is not null
      or (
        p_owner = (select id from profiles where is_admin order by created_at limit 1)
        and p.creada >= date_trunc('month', current_date - interval '1 month')
        and not exists (
          select 1 from clientes c join exness_cuentas x on x.cuenta = trim(c.cuenta) where x.client_uid = u.client_uid
        )
      )
    );
$$;
revoke all on function exness_base_calificar(uuid) from public, anon, authenticated;

create or replace function exness_falta_calificar()
returns table(client_uid text, cliente_id uuid, nombre text, cuenta text, cuentas text[], creada date, ultima date,
  fondeo numeric, rango_deposito int, reward numeric, meta int, estimada boolean)
language sql
security definer
set search_path = public
stable
as $$
  select * from exness_base_calificar(auth.uid()) b where b.reward < b.meta;
$$;
revoke all on function exness_falta_calificar() from public, anon;
grant execute on function exness_falta_calificar() to authenticated;

-- Los que ya llegaron a la meta, por usuario.
create or replace function exness_clientes_en_meta()
returns table(owner_id uuid, client_uid text, cuenta text, reward numeric, meta int)
language sql
security definer
set search_path = public
stable
as $$
  select p.id, b.client_uid, b.cuenta, b.reward, b.meta
  from profiles p
  cross join lateral exness_base_calificar(p.id) b
  where b.reward >= b.meta;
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

-- Los que ya habían llegado quedan anotados, para no avisarte de todos juntos.
insert into exness_calificados (owner_id, client_uid)
select owner_id, client_uid from exness_clientes_en_meta()
on conflict do nothing;

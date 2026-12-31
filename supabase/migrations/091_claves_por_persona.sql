-- Cada persona puede conectar su propia clave de la API de Exness. Correr DESPUÉS de la 090.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query > Run.

-- La clave privada llega ya cifrada desde el servidor. Sin políticas: la app no puede leer esta tabla directamente.
create table if not exists exness_credenciales (
  owner_id uuid primary key references profiles(id) on delete cascade,
  api_key text not null,
  secreto_cifrado text not null,
  host text not null,
  creada timestamptz not null default now(),
  primera_vez timestamptz,
  ultima timestamptz,
  cuentas int,
  clientes int,
  error text
);
alter table exness_credenciales enable row level security;

-- De qué clave salió cada dato (vacío = la clave general del administrador).
alter table exness_cuentas add column if not exists fuente uuid;
alter table exness_uids add column if not exists fuente uuid;
alter table exness_rewards add column if not exists fuente uuid;

-- La sincronización general no pisa lo que vino de la clave de otra persona.
create or replace function exness_proteger_fuente()
returns trigger
language plpgsql
as $$
begin
  if old.fuente is not null and old.fuente::text <> coalesce(current_setting('app.fuente', true), '') then
    return null;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
drop trigger if exists proteger_fuente on exness_cuentas;
create trigger proteger_fuente before update or delete on exness_cuentas for each row execute function exness_proteger_fuente();
drop trigger if exists proteger_fuente on exness_uids;
create trigger proteger_fuente before update or delete on exness_uids for each row execute function exness_proteger_fuente();
drop trigger if exists proteger_fuente on exness_rewards;
create trigger proteger_fuente before delete on exness_rewards for each row execute function exness_proteger_fuente();

create or replace function exness_no_duplicar_reward()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if exists (select 1 from exness_rewards r where r.client_uid = new.client_uid and r.mes = new.mes) then return null; end if;
  return new;
end;
$$;
drop trigger if exists no_duplicar on exness_rewards;
create trigger no_duplicar before insert on exness_rewards for each row execute function exness_no_duplicar_reward();

-- Quien tiene clave propia recibe solo los avisos que salen de ella (y el de "calificó").
create or replace function exness_solo_fuente_propia()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from exness_credenciales c where c.owner_id = new.owner_id)
     and coalesce(current_setting('app.fuente', true), '') <> new.owner_id::text
     and coalesce(current_setting('app.libre', true), '') <> '1' then
    return null;
  end if;
  return new;
end;
$$;
drop trigger if exists solo_fuente on exness_eventos;
create trigger solo_fuente before insert on exness_eventos for each row execute function exness_solo_fuente_propia();
drop trigger if exists solo_fuente on notificaciones;
create trigger solo_fuente before insert on notificaciones for each row when (new.tipo = 'exness') execute function exness_solo_fuente_propia();

create or replace function exness_exigir_secreto(p_secret text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_secret is distinct from (select value from app_secrets where key = 'cron_secret') then
    raise exception 'unauthorized';
  end if;
end;
$$;
revoke all on function exness_exigir_secreto(text) from public, anon, authenticated;

create or replace function exness_cred_guardar(p_secret text, p_owner uuid, p_key text, p_cifrado text, p_host text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform exness_exigir_secreto(p_secret);
  insert into exness_credenciales (owner_id, api_key, secreto_cifrado, host) values (p_owner, p_key, p_cifrado, p_host)
  on conflict (owner_id) do update set api_key = excluded.api_key, secreto_cifrado = excluded.secreto_cifrado,
    host = excluded.host, error = null;
end;
$$;

create or replace function exness_cred_leer(p_secret text)
returns table(owner_id uuid, api_key text, secreto_cifrado text, host text)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  perform exness_exigir_secreto(p_secret);
  return query select c.owner_id, c.api_key, c.secreto_cifrado, c.host from exness_credenciales c order by c.ultima nulls first;
end;
$$;

create or replace function exness_cred_borrar(p_secret text, p_owner uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform exness_exigir_secreto(p_secret);
  perform set_config('app.fuente', p_owner::text, true);
  update exness_cuentas set fuente = null where fuente = p_owner;
  update exness_uids set fuente = null where fuente = p_owner;
  update exness_rewards set fuente = null where fuente = p_owner;
  delete from exness_credenciales where owner_id = p_owner;
end;
$$;

create or replace function exness_cred_error(p_secret text, p_owner uuid, p_error text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform exness_exigir_secreto(p_secret);
  update exness_credenciales set error = left(p_error, 500) where owner_id = p_owner;
end;
$$;

-- Lo que cada persona ve de su conexión (nunca la clave privada).
create or replace function exness_cred_estado()
returns table(api_key_final text, host text, ultima timestamptz, cuentas int, clientes int, error text)
language sql
security definer
set search_path = public
stable
as $$
  select right(c.api_key, 4), c.host, c.ultima, c.cuentas, c.clientes, c.error
  from exness_credenciales c where c.owner_id = auth.uid();
$$;
revoke all on function exness_cred_estado() from public, anon;
grant execute on function exness_cred_estado() to authenticated;

revoke all on function exness_cred_guardar(text, uuid, text, text, text) from public;
grant execute on function exness_cred_guardar(text, uuid, text, text, text) to anon, authenticated;
revoke all on function exness_cred_leer(text) from public;
grant execute on function exness_cred_leer(text) to anon, authenticated;
revoke all on function exness_cred_borrar(text, uuid) from public;
grant execute on function exness_cred_borrar(text, uuid) to anon, authenticated;
revoke all on function exness_cred_error(text, uuid, text) from public;
grant execute on function exness_cred_error(text, uuid, text) to anon, authenticated;

-- Sincronización de una persona con su propia clave: guarda sus datos y genera sus avisos.
create or replace function exness_sincronizar_propio(p_secret text, p_owner uuid, p_cuentas jsonb, p_clientes jsonb, p_rewards jsonb)
returns table(owner_id uuid, titulo text, cuerpo text)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_primera timestamptz;
begin
  perform exness_exigir_secreto(p_secret);
  perform pg_advisory_xact_lock(hashtext('exness_sincronizar'));
  perform set_config('app.fuente', p_owner::text, true);
  select c.primera_vez into v_primera from exness_credenciales c where c.owner_id = p_owner;

  drop table if exists p_ctas, p_clis, p_vinc, p_ult, p_ev, p_rw;

  create temp table p_ctas as
    select distinct on (trim(r->>'cuenta'))
      trim(r->>'cuenta') as cuenta, coalesce(nullif(r->>'uid', ''), 'cta:' || trim(r->>'cuenta')) as uid,
      r->>'tipo' as tipo, r->>'plataforma' as plataforma,
      nullif(r->>'creada', '')::date as creada, nullif(r->>'ultima', '')::date as ultima
    from jsonb_array_elements(p_cuentas) r
    where coalesce(trim(r->>'cuenta'), '') <> '';

  create temp table p_clis as
    select distinct on (r->>'uid')
      r->>'uid' as uid, nullif(r->>'reg', '')::date as reg,
      coalesce((r->>'ftd')::boolean, false) as ftd, coalesce((r->>'ftt')::boolean, false) as ftt,
      (r->>'deposito')::int as deposito, (r->>'saldo')::int as saldo,
      nullif(r->>'operacion', '')::date as operacion, (r->>'fallidos')::int as fallidos,
      coalesce((r->>'reward')::numeric, 0) as reward
    from jsonb_array_elements(p_clientes) r
    where coalesce(r->>'uid', '') <> '';

  create temp table p_vinc as
    select distinct on (a.uid) c.id as cliente_id, c.nombre, trim(c.cuenta) as cuenta_cargada, a.uid, c.inactivo
    from clientes c join p_ctas a on a.cuenta = trim(c.cuenta)
    where c.owner_id = p_owner
    order by a.uid, c.created_at;

  create temp table p_ult as select uid, max(ultima) as ultima from p_ctas group by uid;
  create temp table p_ev (cliente_id uuid, cuenta text, tipo text, titulo text, detalle text);

  if v_primera is not null then
    insert into p_ev
    select v.cliente_id, a.cuenta, 'cuenta_nueva', 'Cuenta nueva de un cliente', v.nombre || ' abrió otra cuenta: ' || a.cuenta || '.'
    from p_ctas a join p_vinc v on v.uid = a.uid
    where not exists (select 1 from exness_cuentas x where x.cuenta = a.cuenta)
      and exists (select 1 from exness_cuentas x where x.client_uid = a.uid);

    insert into p_ev
    select v.cliente_id, v.cuenta_cargada, 'primer_deposito', 'Primer depósito', v.nombre || ' hizo su primer depósito.'
    from p_clis n join p_vinc v on v.uid = n.uid left join exness_uids u on u.client_uid = n.uid
    where n.ftd and not coalesce(u.ftd, false) and (u.client_uid is not null or n.reg >= v_primera::date - 7);

    insert into p_ev
    select v.cliente_id, v.cuenta_cargada, 'primera_operacion', 'Primera operación', v.nombre || ' hizo su primera operación.'
    from p_clis n join p_vinc v on v.uid = n.uid left join exness_uids u on u.client_uid = n.uid
    where n.ftt and not coalesce(u.ftt, false) and (u.client_uid is not null or n.reg >= v_primera::date - 7);

    insert into p_ev
    select v.cliente_id, v.cuenta_cargada, 'volvio_a_operar', 'Volvió a operar',
      v.nombre || ' volvió a operar después de ' || (t.ultima - o.ultima) || ' días.'
    from p_ult t
    join (select client_uid, max(ultima_operacion) as ultima from exness_cuentas group by client_uid) o on o.client_uid = t.uid
    join p_vinc v on v.uid = t.uid
    where t.ultima - o.ultima >= 5;

    insert into p_ev
    select v.cliente_id, v.cuenta_cargada, 'recarga', 'Recargó su cuenta', v.nombre || ' volvió a depositar.'
    from p_clis n join exness_uids u on u.client_uid = n.uid join p_vinc v on v.uid = n.uid
    where u.ftd and n.deposito > u.rango_deposito;

    insert into p_ev
    select v.cliente_id, v.cuenta_cargada, 'baja_saldo', 'Bajó su saldo', v.nombre || ' bajó su saldo (pérdida o retiro).'
    from p_clis n join exness_uids u on u.client_uid = n.uid join p_vinc v on v.uid = n.uid
    where n.saldo < u.rango_saldo;

    insert into p_ev
    select v.cliente_id, v.cuenta_cargada, 'deposito_fallido', 'Falló un depósito',
      'A ' || v.nombre || ' le falló un depósito — escribile para ayudar.'
    from p_clis n join p_vinc v on v.uid = n.uid join exness_uids u on u.client_uid = n.uid
    where n.fallidos > u.depositos_fallidos;

    insert into p_ev
    select null, (select min(a.cuenta) from p_ctas a where a.uid = n.uid), 'cuenta_nueva', 'Cuenta nueva en Exness',
      'Se registró una persona nueva (ID ' || n.uid || ').'
    from p_clis n
    where n.reg >= v_primera::date - 1
      and not exists (select 1 from exness_uids u where u.client_uid = n.uid)
      and not exists (select 1 from p_vinc v where v.uid = n.uid);
  end if;

  insert into p_ev
  select v.cliente_id, v.cuenta_cargada, 'inactividad', 'Dejó de operar',
    v.nombre || ' no opera hace ' || (current_date - greatest(t.ultima, k.operacion)) || ' días.'
  from p_vinc v
  join p_ult t on t.uid = v.uid
  left join p_clis k on k.uid = v.uid
  where not v.inactivo
    and greatest(t.ultima, k.operacion) between current_date - 10 and current_date - 5
    and not exists (
      select 1 from exness_eventos e
      where e.cliente_id = v.cliente_id and e.tipo = 'inactividad' and e.created_at::date > greatest(t.ultima, k.operacion)
    );

  insert into exness_eventos (owner_id, cliente_id, cuenta, tipo, titulo, detalle)
  select p_owner, e.cliente_id, e.cuenta, e.tipo, e.titulo, e.detalle from p_ev e;
  insert into notificaciones (owner_id, tipo, titulo, cuerpo, cliente_id)
  select p_owner, 'exness', e.titulo, e.detalle, e.cliente_id from p_ev e;

  insert into exness_cuentas (cuenta, client_uid, tipo_cuenta, plataforma, creada, ultima_operacion, fuente)
  select cuenta, uid, tipo, plataforma, creada, ultima, p_owner from p_ctas
  on conflict (cuenta) do update set
    client_uid = excluded.client_uid, tipo_cuenta = excluded.tipo_cuenta, plataforma = excluded.plataforma,
    creada = excluded.creada, ultima_operacion = coalesce(excluded.ultima_operacion, exness_cuentas.ultima_operacion),
    fuente = excluded.fuente;

  insert into exness_uids (client_uid, ftd, ftt, rango_deposito, rango_saldo, registro, depositos_fallidos, reward_usd, fuente)
  select uid, ftd, ftt, deposito, saldo, reg, fallidos, reward, p_owner from p_clis
  on conflict (client_uid) do update set
    ftd = excluded.ftd, ftt = excluded.ftt, rango_deposito = excluded.rango_deposito, rango_saldo = excluded.rango_saldo,
    registro = excluded.registro, depositos_fallidos = excluded.depositos_fallidos, reward_usd = excluded.reward_usd,
    fuente = excluded.fuente;

  create temp table p_rw as
    select coalesce(nullif(trim(r->>'uid'), ''), (select a.uid from p_ctas a where a.cuenta = trim(r->>'cuenta') limit 1),
             'cta:' || trim(r->>'cuenta')) as uid,
      r->>'mes' as mes, sum(coalesce((r->>'reward')::numeric, 0)) as reward, sum(coalesce((r->>'lotes')::numeric, 0)) as lotes
    from jsonb_array_elements(p_rewards) r
    where coalesce(r->>'mes', '') <> ''
    group by 1, 2;
  delete from exness_rewards w where w.fuente = p_owner and w.mes in (select mes from p_rw);
  delete from exness_rewards w using p_rw n where w.client_uid = n.uid and w.mes = n.mes and w.fuente is null;
  insert into exness_rewards (client_uid, mes, reward_usd, lotes, fuente) select uid, mes, reward, lotes, p_owner from p_rw;

  update clientes c set exness_ultima_operacion = t.ultima, exness_sync_at = now()
  from p_ctas a join p_ult t on t.uid = a.uid
  where a.cuenta = trim(c.cuenta) and c.owner_id = p_owner;

  update exness_credenciales c set primera_vez = coalesce(c.primera_vez, now()), ultima = now(),
    cuentas = (select count(*) from p_ctas), clientes = (select count(*) from p_clis), error = null
  where c.owner_id = p_owner;

  return query select p_owner, e.titulo, e.detalle from p_ev e;
end;
$$;
revoke all on function exness_sincronizar_propio(text, uuid, jsonb, jsonb, jsonb) from public;
grant execute on function exness_sincronizar_propio(text, uuid, jsonb, jsonb, jsonb) to anon, authenticated;

-- Las consultas del administrador dejan de incluir los datos de las claves de otras personas.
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
      (array_agg(x.fuente) filter (where x.fuente is not null))[1] as fuente,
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
        -- Sin cargar: los de la clave propia; el administrador ve además los de la clave general.
        (p.fuente = p_owner or (p.fuente is null and p_owner = (select id from profiles where is_admin order by created_at limit 1)))
        and p.creada >= date_trunc('month', current_date - interval '1 month')
        and not exists (
          select 1 from clientes c join exness_cuentas x on x.cuenta = trim(c.cuenta) where x.client_uid = u.client_uid
        )
      )
    );
$$;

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
    and (c.id is not null or r.fuente = auth.uid()
      or (r.fuente is null and auth.uid() = (select id from profiles where is_admin order by created_at limit 1)))
  order by r.reward_usd desc
  limit 200;
$$;

create or replace function exness_spread_mes(p_mes text)
returns table(total numeric, clientes int)
language sql
security definer
set search_path = public
stable
as $$
  select coalesce(sum(r.reward_usd), 0), count(*)::int
  from exness_rewards r
  where r.mes = p_mes and r.reward_usd > 0
    and (
      (r.fuente is null and auth.uid() = (select id from profiles where is_admin order by created_at limit 1))
      or r.fuente = auth.uid()
      or exists (
        select 1 from clientes cl join exness_cuentas x on x.cuenta = trim(cl.cuenta)
        where x.client_uid = r.client_uid and cl.owner_id = auth.uid()
      )
    );
$$;

create or replace function exness_personas_nuevas()
returns table(client_uid text, registro date, cuentas text, cuenta text, ftd boolean, ftt boolean)
language sql
security definer
set search_path = public
stable
as $$
  select u.client_uid, u.registro,
    string_agg(x.cuenta, ', ' order by x.cuenta), min(x.cuenta), u.ftd, u.ftt
  from exness_uids u
  left join exness_cuentas x on x.client_uid = u.client_uid
  where auth.uid() = (select id from profiles where is_admin order by created_at limit 1)
    and u.fuente is null
    and u.registro >= current_date - 30
    and not exists (
      select 1 from clientes c join exness_cuentas y on y.cuenta = trim(c.cuenta) where y.client_uid = u.client_uid
    )
  group by u.client_uid, u.registro, u.ftd, u.ftt
  order by u.registro desc;
$$;

create or replace function exness_interesados()
returns table(client_uid text, registro date, cuentas text, cuenta text, ftd boolean, ftt boolean, nombre text, email text, whatsapp text)
language sql
security definer
set search_path = public
stable
as $$
  select u.client_uid, u.registro, string_agg(x.cuenta, ', ' order by x.cuenta), min(x.cuenta), u.ftd, u.ftt,
    i.nombre, i.email, i.whatsapp
  from exness_uids u
  left join exness_cuentas x on x.client_uid = u.client_uid
  left join exness_interesados i on i.client_uid = u.client_uid
  where auth.uid() = (select id from profiles where is_admin order by created_at limit 1)
    and u.fuente is null
    and u.registro >= current_date - 90
    and not exists (
      select 1 from clientes c join exness_cuentas y on y.cuenta = trim(c.cuenta) where y.client_uid = u.client_uid
    )
  group by u.client_uid, u.registro, u.ftd, u.ftt, i.nombre, i.email, i.whatsapp
  order by u.registro desc;
$$;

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
          from exness_rewards where fuente is null group by mes
        ) s), '[]'::jsonb),
      'clientes', coalesce((
        select jsonb_agg(c) from (
          select u.registro, u.ftd, u.ftt, max(x.ultima_operacion) as ultima,
            coalesce(bool_or(r.estado ilike 'cpa%'), false) as califico
          from exness_uids u
          left join exness_cuentas x on x.client_uid = u.client_uid
          left join revolution_cuentas r on r.cuenta = x.cuenta and r.owner_id = auth.uid()
          where u.fuente is null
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
  perform set_config('app.libre', '1', true);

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

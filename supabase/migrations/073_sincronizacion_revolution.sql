-- Sincronización: "Dejó de operar" a los 4 días, Interesados (personas nuevas con sus datos de contacto)
-- y el corte de Revolution (cuentas falsas, calificaciones y spread).
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query > Run.

-- Contacto que cargás de cada persona nueva (todavía no es cliente).
create table if not exists exness_interesados (
  client_uid text primary key,
  owner_id uuid not null references profiles(id) on delete cascade,
  nombre text,
  email text,
  whatsapp text,
  updated_at timestamptz not null default now()
);
alter table exness_interesados enable row level security;
drop policy if exists "exness_interesados: solo el dueño" on exness_interesados;
create policy "exness_interesados: solo el dueño" on exness_interesados for all to authenticated
  using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

-- Registrados en los últimos 90 días que todavía no cargaste como clientes, con los datos que ya anotaste.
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
    and u.registro >= current_date - 90
    and not exists (
      select 1 from clientes c join exness_cuentas y on y.cuenta = trim(c.cuenta) where y.client_uid = u.client_uid
    )
  group by u.client_uid, u.registro, u.ftd, u.ftt, i.nombre, i.email, i.whatsapp
  order by u.registro desc;
$$;
revoke all on function exness_interesados() from public;
grant execute on function exness_interesados() to authenticated;

-- Corte de Revolution (CSV "Detalle"): una fila por cuenta. Cada importación reemplaza la anterior.
create table if not exists revolution_cuentas (
  owner_id uuid not null references profiles(id) on delete cascade,
  cuenta text not null,
  origen text,
  cuenta_trading text,
  partner_origen text,
  primer_deposito date,
  usuario_unico text,
  estado text,
  neto_d1 numeric,
  neto_acumulado numeric,
  spread_mes numeric not null default 0,
  spread_20 numeric not null default 0,
  spread_acumulado numeric not null default 0,
  cpa text,
  detalle text,
  corte date,
  primary key (owner_id, cuenta)
);
alter table revolution_cuentas enable row level security;
drop policy if exists "revolution_cuentas: solo el dueño" on revolution_cuentas;
create policy "revolution_cuentas: solo el dueño" on revolution_cuentas for all to authenticated
  using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create or replace function exness_sincronizar(p_secret text, p_cuentas jsonb, p_clientes jsonb)
returns table(owner_id uuid, titulo text, cuerpo text)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_secret text;
  v_primera timestamptz;
  v_duenio uuid;
begin
  select value into v_secret from app_secrets where key = 'cron_secret';
  if v_secret is null or p_secret is distinct from v_secret then
    raise exception 'unauthorized';
  end if;

  -- Evita que dos corridas simultáneas dupliquen los avisos.
  perform pg_advisory_xact_lock(hashtext('exness_sincronizar'));
  select primera_vez into v_primera from exness_sync_estado where id = 1;
  -- El reporte es el de la cuenta partner: las personas nuevas son del primer administrador.
  select id into v_duenio from profiles where is_admin order by created_at limit 1;

  drop table if exists t_cuentas, t_clientes, t_vinc, t_ev, t_ultima;

  create temp table t_cuentas as
    select distinct on (trim(r->>'cuenta'))
      trim(r->>'cuenta') as cuenta,
      coalesce(nullif(r->>'uid', ''), 'cta:' || trim(r->>'cuenta')) as uid,
      r->>'tipo' as tipo,
      r->>'plataforma' as plataforma,
      nullif(r->>'creada', '')::date as creada,
      nullif(r->>'ultima', '')::date as ultima
    from jsonb_array_elements(p_cuentas) r
    where coalesce(trim(r->>'cuenta'), '') <> '';

  create temp table t_clientes as
    select distinct on (r->>'uid')
      r->>'uid' as uid,
      nullif(r->>'reg', '')::date as reg,
      coalesce((r->>'ftd')::boolean, false) as ftd,
      coalesce((r->>'ftt')::boolean, false) as ftt,
      (r->>'deposito')::int as deposito,
      (r->>'saldo')::int as saldo,
      nullif(r->>'operacion', '')::date as operacion,
      (r->>'fallidos')::int as fallidos
    from jsonb_array_elements(p_clientes) r
    where coalesce(r->>'uid', '') <> '';

  -- Quién es cada ID de Exness en la app: el cliente que tiene cargado uno de sus números de cuenta.
  create temp table t_vinc as
    select distinct on (c.owner_id, a.uid)
      c.owner_id, c.id as cliente_id, c.nombre, trim(c.cuenta) as cuenta_cargada, a.uid,
      coalesce(c.fecha, c.created_at::date) as alta, c.inactivo
    from clientes c
    join t_cuentas a on a.cuenta = trim(c.cuenta)
    order by c.owner_id, a.uid, c.created_at;

  -- Última operación de cada ID (la más reciente entre todas sus cuentas).
  create temp table t_ultima as
    select uid, max(ultima) as ultima from t_cuentas group by uid;

  create temp table t_ev (owner_id uuid, cliente_id uuid, cuenta text, tipo text, titulo text, detalle text);

  -- La primera corrida solo toma la foto inicial, para no avisar de cosas viejas.
  if v_primera is not null then
    insert into t_ev
    select v.owner_id, v.cliente_id, a.cuenta, 'cuenta_nueva', 'Cuenta nueva de un cliente',
      v.nombre || ' abrió otra cuenta: ' || a.cuenta || coalesce(' (' || nullif(a.tipo, '') || ')', '') || '.'
    from t_cuentas a
    join t_vinc v on v.uid = a.uid
    where not exists (select 1 from exness_cuentas x where x.cuenta = a.cuenta)
      and exists (select 1 from exness_cuentas x where x.client_uid = a.uid);

    insert into t_ev
    select v.owner_id, v.cliente_id, v.cuenta_cargada, 'primer_deposito', 'Primer depósito',
      v.nombre || ' hizo su primer depósito.'
    from t_clientes n
    join t_vinc v on v.uid = n.uid
    left join exness_uids u on u.client_uid = n.uid
    where n.ftd and not coalesce(u.ftd, false)
      and (u.client_uid is not null or n.reg >= v_primera::date - 7);

    insert into t_ev
    select v.owner_id, v.cliente_id, v.cuenta_cargada, 'primera_operacion', 'Primera operación',
      v.nombre || ' hizo su primera operación.'
    from t_clientes n
    join t_vinc v on v.uid = n.uid
    left join exness_uids u on u.client_uid = n.uid
    where n.ftt and not coalesce(u.ftt, false)
      and (u.client_uid is not null or n.reg >= v_primera::date - 7);

    insert into t_ev
    select v.owner_id, v.cliente_id, v.cuenta_cargada, 'volvio_a_operar', 'Volvió a operar',
      v.nombre || ' volvió a operar después de ' || (t.ultima - o.ultima) || ' días.'
    from t_ultima t
    join (select client_uid, max(ultima_operacion) as ultima from exness_cuentas group by client_uid) o on o.client_uid = t.uid
    join t_vinc v on v.uid = t.uid
    where o.ultima is not null and t.ultima - o.ultima >= 5;

    insert into t_ev
    select v.owner_id, v.cliente_id, v.cuenta_cargada, 'recarga', 'Recargó su cuenta',
      v.nombre || ' volvió a depositar.'
    from t_clientes n
    join exness_uids u on u.client_uid = n.uid
    join t_vinc v on v.uid = n.uid
    where u.ftd and n.deposito > u.rango_deposito;

    -- Saldo que baja: si no operó ayer ni hoy, lo más probable es un retiro. Clientes cargados y
    -- personas registradas en los últimos 30 días.
    insert into t_ev
    select coalesce(v.owner_id, v_duenio), v.cliente_id,
      coalesce(v.cuenta_cargada, (select min(a.cuenta) from t_cuentas a where a.uid = n.uid)),
      'baja_saldo',
      case when o.opero then 'Bajó su saldo' else 'Posible retiro' end,
      case when v.cliente_id is not null then v.nombre else 'La persona nueva ' || n.uid end
        || case when o.opero then ' bajó su saldo operando (puede ser pérdida o retiro).'
           else ' bajó su saldo sin operar: posible retiro.' end
    from t_clientes n
    join exness_uids u on u.client_uid = n.uid
    left join t_vinc v on v.uid = n.uid
    cross join lateral (
      select coalesce(greatest((select max(t.ultima) from t_ultima t where t.uid = n.uid), n.operacion) >= current_date - 1, false) as opero
    ) o
    where n.saldo < u.rango_saldo
      and (v.cliente_id is not null or (v_duenio is not null and n.reg >= current_date - 30
        and not exists (select 1 from clientes c join t_cuentas a on a.cuenta = trim(c.cuenta) where a.uid = n.uid)));
  end if;

  -- Dejó de operar: más de 4 días sin operar en ninguna de sus cuentas (todos los clientes cargados).
  -- Avisa una sola vez por racha, cuando cruza los 4 días. Si hace más de 10 días que dejó de operar
  -- ya no es una novedad y no se avisa.
  insert into t_ev
  select v.owner_id, v.cliente_id, v.cuenta_cargada, 'inactividad', 'Dejó de operar',
    v.nombre || ' no opera hace ' || (current_date - greatest(t.ultima, k.operacion)) || ' días.'
  from t_vinc v
  join t_ultima t on t.uid = v.uid
  left join t_clientes k on k.uid = v.uid
  where not v.inactivo
    and greatest(t.ultima, k.operacion) between current_date - 10 and current_date - 5
    and not exists (
      select 1 from exness_eventos e
      where e.cliente_id = v.cliente_id and e.tipo = 'inactividad'
        and e.created_at::date > greatest(t.ultima, k.operacion)
    );

  -- Opera (últimos 14 días) en otro tipo de cuenta y no en Standard Plus. Todos los clientes
  -- cargados, un aviso cada 30 días como máximo. Solo si el reporte trae alguna cuenta "Plus" (si no, no se puede distinguir).
  insert into t_ev
  select v.owner_id, v.cliente_id, v.cuenta_cargada, 'sin_standard_plus', 'No opera en Standard Plus',
    v.nombre || ' está operando en ' || o.tipos || ' y no en Standard Plus.'
  from t_vinc v
  join (
    select uid, string_agg(distinct coalesce(nullif(tipo, ''), 'otra cuenta'), ', ') as tipos
    from t_cuentas
    where ultima >= current_date - 14 and lower(coalesce(tipo, '')) not like '%plus%'
    group by uid
  ) o on o.uid = v.uid
  where not v.inactivo
    and exists (select 1 from t_cuentas where lower(coalesce(tipo, '')) like '%plus%')
    and not exists (select 1 from t_cuentas p where p.uid = v.uid and lower(coalesce(p.tipo, '')) like '%plus%' and p.ultima >= current_date - 14)
    and not exists (
      select 1 from notificaciones n
      where n.cliente_id = v.cliente_id and n.tipo = 'exness' and n.titulo = 'No opera en Standard Plus'
        and n.created_at >= now() - interval '30 days'
    );

  -- Personas que se registraron desde que arrancó la sincronización y todavía no están cargadas.
  if v_primera is not null and v_duenio is not null then
    drop table if exists t_sueltos;
    create temp table t_sueltos as
      select n.uid, n.ftd, u.client_uid is null as es_nuevo, coalesce(u.ftd, false) as ftd_antes,
        (select string_agg(a.cuenta, ', ' order by a.cuenta) from t_cuentas a where a.uid = n.uid) as numeros,
        (select min(a.cuenta) from t_cuentas a where a.uid = n.uid) as cuenta,
        (select string_agg(a.cuenta, ', ' order by a.cuenta) from t_cuentas a
          where a.uid = n.uid and not exists (select 1 from exness_cuentas x where x.cuenta = a.cuenta)) as recientes
      from t_clientes n
      left join exness_uids u on u.client_uid = n.uid
      where n.reg >= v_primera::date - 1
        and not exists (select 1 from clientes c join t_cuentas a on a.cuenta = trim(c.cuenta) where a.uid = n.uid);

    insert into t_ev
    select v_duenio, null, s.cuenta, 'cuenta_nueva', 'Cuenta nueva en Exness',
      case when s.es_nuevo then 'Se registró una persona nueva (ID ' || s.uid || ')' || coalesce(' — cuenta ' || s.numeros, ', todavía sin cuenta de trading') || '.'
        else 'La persona nueva ' || s.uid || ' abrió la cuenta ' || s.recientes || '.' end
    from t_sueltos s
    where s.es_nuevo or s.recientes is not null;

    insert into t_ev
    select v_duenio, null, s.cuenta, 'primer_deposito', 'Primer depósito',
      'Una cuenta nueva depositó: ID ' || s.uid || coalesce(' — cuenta ' || s.numeros, '') || '.'
    from t_sueltos s
    where s.ftd and not s.ftd_antes;
    drop table t_sueltos;
  end if;

  -- Depósitos fallidos en la última semana (Exness da un rango, no la cantidad): se avisa cuando
  -- sube. El valor más bajo del reporte es "ninguno".
  if v_primera is not null then
    insert into t_ev
    select coalesce(v.owner_id, v_duenio), v.cliente_id,
      coalesce(v.cuenta_cargada, (select min(a.cuenta) from t_cuentas a where a.uid = n.uid)),
      'deposito_fallido', 'Falló un depósito',
      case when v.cliente_id is not null then 'A ' || v.nombre || ' le falló un depósito — escribile para ayudar.'
        else 'A una persona nueva (ID ' || n.uid || ') le falló un depósito.' end
    from t_clientes n
    left join t_vinc v on v.uid = n.uid
    left join exness_uids u on u.client_uid = n.uid
    where n.fallidos > coalesce(u.depositos_fallidos, (select min(fallidos) from t_clientes))
      and (v.cliente_id is not null or (v_duenio is not null and n.reg >= v_primera::date - 1
        and not exists (select 1 from clientes c join t_cuentas a on a.cuenta = trim(c.cuenta) where a.uid = n.uid)));
  end if;

  insert into exness_eventos (owner_id, cliente_id, cuenta, tipo, titulo, detalle)
  select e.owner_id, e.cliente_id, e.cuenta, e.tipo, e.titulo, e.detalle from t_ev e;

  insert into notificaciones (owner_id, tipo, titulo, cuerpo, cliente_id)
  select e.owner_id, 'exness', e.titulo, e.detalle, e.cliente_id from t_ev e;

  insert into exness_cuentas (cuenta, client_uid, tipo_cuenta, plataforma, creada, ultima_operacion)
  select cuenta, uid, tipo, plataforma, creada, ultima from t_cuentas
  on conflict (cuenta) do update set
    client_uid = excluded.client_uid,
    tipo_cuenta = excluded.tipo_cuenta,
    plataforma = excluded.plataforma,
    creada = excluded.creada,
    ultima_operacion = coalesce(excluded.ultima_operacion, exness_cuentas.ultima_operacion);

  insert into exness_uids (client_uid, ftd, ftt, rango_deposito, rango_saldo, registro, depositos_fallidos)
  select uid, ftd, ftt, deposito, saldo, reg, fallidos from t_clientes
  on conflict (client_uid) do update set
    ftd = excluded.ftd, ftt = excluded.ftt,
    rango_deposito = excluded.rango_deposito, rango_saldo = excluded.rango_saldo, registro = excluded.registro, depositos_fallidos = excluded.depositos_fallidos;

  update exness_eventos e set cliente_id = c.id
  from clientes c
  where e.cliente_id is null and c.owner_id = e.owner_id and trim(c.cuenta) = e.cuenta;

  update clientes c set exness_ultima_operacion = t.ultima, exness_sync_at = now()
  from t_cuentas a
  join t_ultima t on t.uid = a.uid
  where a.cuenta = trim(c.cuenta);

  insert into exness_sync_estado (id, primera_vez, ultima, cuentas, clientes, error)
  values (1, now(), now(), (select count(*) from t_cuentas), (select count(*) from t_clientes), null)
  on conflict (id) do update set
    primera_vez = coalesce(exness_sync_estado.primera_vez, excluded.primera_vez),
    ultima = excluded.ultima, cuentas = excluded.cuentas, clientes = excluded.clientes, error = null;

  return query select e.owner_id, e.titulo, e.detalle from t_ev e;
  drop table t_cuentas, t_clientes, t_vinc, t_ultima;
end;
$$;

-- Vuelve el aviso de "primera operación" apenas Exness enciende la marca (más rápido), y agrega una forma
-- de medir su efectividad: cuántos de esos avisos después figuran como operación en Exness.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query > Run.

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

  drop table if exists t_cuentas, t_clientes, t_vinc, t_ev, t_ultima, t_rank;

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

  -- Riesgo de cuenta falsa: "posible retiro" (bajó el saldo sin operar) de un cliente con menos de 60 días
  -- desde su primer depósito. Si retira antes, Revolution marca la cuenta como falsa y no la paga.
  update t_ev e
  set tipo = 'riesgo_falsa',
      titulo = 'Riesgo de cuenta falsa',
      detalle = v.nombre || ' bajó su saldo sin operar y su primer depósito fue hace ' || (current_date - p.fecha)
        || ' días (menos de 60): si retira, Revolution puede marcar la cuenta como falsa. Hablale ya.'
  from t_vinc v
  cross join lateral (
    select coalesce((select min(r.primer_deposito) from revolution_cuentas r where r.cuenta = v.cuenta_cargada), v.alta) as fecha
  ) p
  where e.tipo = 'baja_saldo' and e.titulo = 'Posible retiro'
    and e.cliente_id = v.cliente_id and e.owner_id = v.owner_id
    and p.fecha > current_date - 60;

  -- Puesto de cada cliente en el ranking de spread del mes (lo que paga Exness). El administrador compite con
  -- todos los IDs; el resto, solo con sus clientes. A los 20 primeros se les suma el puesto en el aviso.
  create temp table t_rank as
    select v.owner_id, v.cliente_id, rr.reward_usd,
      1 + (
        select count(*) from exness_rewards r2
        where r2.mes = to_char(current_date, 'YYYY-MM') and r2.reward_usd > rr.reward_usd
          and (v.owner_id = v_duenio or exists (select 1 from t_vinc v2 where v2.owner_id = v.owner_id and v2.uid = r2.client_uid))
      ) as pos
    from t_vinc v
    join exness_rewards rr on rr.client_uid = v.uid and rr.mes = to_char(current_date, 'YYYY-MM') and rr.reward_usd > 0;

  update t_ev e
  set detalle = e.detalle || ' Es tu #' || r.pos || ' en spread este mes (US$' || round(r.reward_usd) || ').'
  from t_rank r
  where r.cliente_id = e.cliente_id and r.owner_id = e.owner_id and r.pos <= 20;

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
  drop table t_cuentas, t_clientes, t_vinc, t_ultima, t_rank;
end;
$$;

-- Efectividad del aviso: cada "primera operación" avisada y si Exness ya muestra una operación de ese cliente.
create or replace function exness_efectividad_primera_operacion()
returns table(cliente_id uuid, nombre text, avisado timestamptz, confirmada boolean)
language sql
security definer
set search_path = public
stable
as $$
  select e.cliente_id, c.nombre, e.created_at,
    (select max(x2.ultima_operacion) from exness_cuentas x1
       join exness_cuentas x2 on x2.client_uid = x1.client_uid
       where x1.cuenta = trim(c.cuenta)) is not null
  from exness_eventos e
  join clientes c on c.id = e.cliente_id
  where e.tipo = 'primera_operacion' and e.owner_id = auth.uid()
  order by e.created_at desc;
$$;
revoke all on function exness_efectividad_primera_operacion() from public;
grant execute on function exness_efectividad_primera_operacion() to authenticated;

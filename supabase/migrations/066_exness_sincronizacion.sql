-- Sincronización con la API nueva de Exness: guarda el estado de cada cliente y cuenta,
-- compara con la corrida anterior y genera los avisos.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query > Run.

-- Cuentas de trading que devuelve Exness (client_uid = ID de cliente, 8 caracteres).
create table if not exists exness_cuentas (
  cuenta text primary key,
  client_uid text not null,
  tipo_cuenta text,
  plataforma text,
  creada date,
  ultima_operacion date
);
create index if not exists exness_cuentas_uid_idx on exness_cuentas(client_uid);

-- Estado de cada cliente (los montos vienen como rangos del 1 al 6, no exactos).
create table if not exists exness_uids (
  client_uid text primary key,
  ftd boolean not null default false,
  ftt boolean not null default false,
  rango_deposito int,
  rango_saldo int
);

create table if not exists exness_eventos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  cliente_id uuid references clientes(id) on delete cascade,
  cuenta text,
  tipo text not null,
  titulo text not null,
  detalle text not null,
  created_at timestamptz not null default now()
);
create index if not exists exness_eventos_owner_idx on exness_eventos(owner_id, created_at desc);

-- Una sola fila: cuándo corrió por última vez y con qué resultado.
create table if not exists exness_sync_estado (
  id int primary key default 1 check (id = 1),
  primera_vez timestamptz,
  ultima timestamptz,
  cuentas int,
  clientes int,
  error text
);

alter table exness_cuentas enable row level security;
alter table exness_uids enable row level security;
alter table exness_eventos enable row level security;
alter table exness_sync_estado enable row level security;

drop policy if exists "exness_eventos: solo el dueño" on exness_eventos;
create policy "exness_eventos: solo el dueño" on exness_eventos for select to authenticated using (auth.uid() = owner_id);

drop policy if exists "exness_sync_estado: lectura" on exness_sync_estado;
create policy "exness_sync_estado: lectura" on exness_sync_estado for select to authenticated using (true);

alter table notificaciones drop constraint if exists notificaciones_tipo_check;
alter table notificaciones add constraint notificaciones_tipo_check
  check (tipo in ('cliente_viejo', 'admin', 'inactividad', 'celebracion', 'racha_riesgo', 'seguimiento_cliente', 'resumen_diario', 'aplauso', 'pulso_diario', 'ranking_podio', 'cliente_enfriado', 'exness'));

-- p_cuentas: [{cuenta, uid, tipo, plataforma, creada, ultima}]
-- p_clientes: [{uid, reg, ftd, ftt, deposito, saldo}]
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
begin
  select value into v_secret from app_secrets where key = 'cron_secret';
  if v_secret is null or p_secret is distinct from v_secret then
    raise exception 'unauthorized';
  end if;

  -- Evita que dos corridas simultáneas dupliquen los avisos.
  perform pg_advisory_xact_lock(hashtext('exness_sincronizar'));
  select primera_vez into v_primera from exness_sync_estado where id = 1;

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
      (r->>'saldo')::int as saldo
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

    insert into t_ev
    select v.owner_id, v.cliente_id, v.cuenta_cargada, 'baja_saldo', 'Bajó su saldo',
      v.nombre || ' tiene menos saldo que antes: puede ser un retiro o pérdidas.'
    from t_clientes n
    join exness_uids u on u.client_uid = n.uid
    join t_vinc v on v.uid = n.uid
    where n.saldo < u.rango_saldo;
  end if;

  -- Inactividad: más de 14 días sin operar, clientes de los últimos 3 meses, máximo un aviso cada 30 días.
  insert into t_ev
  select v.owner_id, v.cliente_id, v.cuenta_cargada, 'inactividad', 'Cliente inactivo',
    v.nombre || ' no opera hace ' || (current_date - t.ultima) || ' días.'
  from t_vinc v
  join t_ultima t on t.uid = v.uid
  where not v.inactivo
    and v.alta >= (current_date - interval '3 months')::date
    and t.ultima < current_date - 14
    and not exists (
      select 1 from notificaciones n
      where n.cliente_id = v.cliente_id and n.created_at >= now() - interval '30 days'
        and (n.tipo = 'cliente_enfriado' or (n.tipo = 'exness' and n.titulo = 'Cliente inactivo'))
    );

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

  insert into exness_uids (client_uid, ftd, ftt, rango_deposito, rango_saldo)
  select uid, ftd, ftt, deposito, saldo from t_clientes
  on conflict (client_uid) do update set
    ftd = excluded.ftd, ftt = excluded.ftt,
    rango_deposito = excluded.rango_deposito, rango_saldo = excluded.rango_saldo;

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

create or replace function exness_registrar_error(p_secret text, p_error text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_secret is distinct from (select value from app_secrets where key = 'cron_secret') then
    raise exception 'unauthorized';
  end if;
  insert into exness_sync_estado (id, error) values (1, p_error)
  on conflict (id) do update set error = excluded.error;
end;
$$;

-- Las cuentas de MIS clientes (todas las del mismo ID de Exness, no solo la que cargué).
create or replace function exness_mis_cuentas()
returns table(cliente_id uuid, nombre text, cuenta_cargada text, cuenta text, tipo_cuenta text, plataforma text,
  creada date, ultima_operacion date, ftd boolean, ftt boolean, rango_deposito int, rango_saldo int)
language sql
security definer
set search_path = public
stable
as $$
  select c.id, c.nombre, trim(c.cuenta), x.cuenta, x.tipo_cuenta, x.plataforma, x.creada, x.ultima_operacion,
    u.ftd, u.ftt, u.rango_deposito, u.rango_saldo
  from clientes c
  join exness_cuentas base on base.cuenta = trim(c.cuenta)
  join exness_cuentas x on x.client_uid = base.client_uid
  left join exness_uids u on u.client_uid = base.client_uid
  where c.owner_id = auth.uid()
  order by c.nombre, x.creada;
$$;

revoke all on function exness_sincronizar(text, jsonb, jsonb) from public;
grant execute on function exness_sincronizar(text, jsonb, jsonb) to anon, authenticated;
revoke all on function exness_registrar_error(text, text) from public;
grant execute on function exness_registrar_error(text, text) to anon, authenticated;
revoke all on function exness_mis_cuentas() from public;
grant execute on function exness_mis_cuentas() to authenticated;

-- Datos históricos mensuales cargados a mano (o importados desde Excel) para
-- meses de los que no hay carga transacción por transacción en esta app —
-- por ejemplo, meses de antes de migrar desde la otra app. Sirve de respaldo
-- para "Rendimiento anual" cuando no hay datos en vivo (ingresos/finanzas)
-- para ese mes. Privado: cada usuario solo ve y edita el suyo.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

create table if not exists historico_mensual (
  owner_id uuid not null references profiles(id) on delete cascade,
  mes text not null, -- 'YYYY-MM'
  ingreso_spread numeric not null default 0,
  ingreso_cpa numeric not null default 0,
  gastos numeric not null default 0,
  ahorros numeric not null default 0,
  fondeos_nuevos int not null default 0,
  clientes_calificados int not null default 0,
  comision numeric not null default 0,
  notas text,
  created_at timestamptz not null default now(),
  primary key (owner_id, mes)
);

alter table historico_mensual enable row level security;

create policy "historico_mensual: solo el dueño"
  on historico_mensual for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

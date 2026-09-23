-- Objetivo mensual en USD (además del de afiliaciones que ya existía) +
-- Centro de misiones del equipo (admin las crea, con premio en texto libre;
-- el progreso se calcula solo a partir de lo que ya se carga en la app).
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

alter table metas_personales add column if not exists objetivo_usd numeric check (objetivo_usd is null or objetivo_usd > 0);

create table if not exists misiones_equipo (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  tipo text not null check (
    tipo in ('presentacion', 'contacto_frio', 'llamada_1a1', 'seguimiento', 'sesion_en_vivo', 'entrada_evento', 'clientes_nuevos', 'calificados')
  ),
  objetivo int not null check (objetivo > 0),
  periodo text not null check (periodo in ('semana', 'mes', 'sprint')),
  fecha_inicio date not null,
  fecha_fin date not null,
  premio text,
  created_by uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table misiones_equipo enable row level security;

drop policy if exists "misiones_equipo: todos leen" on misiones_equipo;
create policy "misiones_equipo: todos leen"
  on misiones_equipo for select
  to authenticated
  using (true);

drop policy if exists "misiones_equipo: admins insertan" on misiones_equipo;
create policy "misiones_equipo: admins insertan"
  on misiones_equipo for insert
  to authenticated
  with check (exists (select 1 from profiles where id = auth.uid() and is_admin));

drop policy if exists "misiones_equipo: admins actualizan" on misiones_equipo;
create policy "misiones_equipo: admins actualizan"
  on misiones_equipo for update
  to authenticated
  using (exists (select 1 from profiles where id = auth.uid() and is_admin));

drop policy if exists "misiones_equipo: admins borran" on misiones_equipo;
create policy "misiones_equipo: admins borran"
  on misiones_equipo for delete
  to authenticated
  using (exists (select 1 from profiles where id = auth.uid() and is_admin));

-- Misiones vigentes hoy, con el progreso del equipo entero, cuánta gente
-- participó y cuánto puso quien llama — todo calculado de clientes /
-- actividad_log, sin tablas nuevas de progreso.
create or replace function misiones_activas_con_progreso()
returns table (
  id uuid,
  titulo text,
  tipo text,
  objetivo int,
  periodo text,
  fecha_inicio date,
  fecha_fin date,
  premio text,
  total bigint,
  participantes bigint,
  mio bigint
)
language sql
security definer
set search_path = public
as $$
  select
    m.id, m.titulo, m.tipo, m.objetivo, m.periodo, m.fecha_inicio, m.fecha_fin, m.premio,
    case
      when m.tipo = 'clientes_nuevos' then
        (select count(*) from clientes c where c.fecha between m.fecha_inicio and m.fecha_fin)
      when m.tipo = 'calificados' then
        (select count(*) from clientes c where c.calificado and c.mes_calificacion is not null
           and to_date(c.mes_calificacion || '-01', 'YYYY-MM-DD') between date_trunc('month', m.fecha_inicio)::date and m.fecha_fin)
      else
        (select coalesce(sum(al.cantidad), 0) from actividad_log al where al.tipo = m.tipo and al.fecha between m.fecha_inicio and m.fecha_fin)
    end as total,
    case
      when m.tipo = 'clientes_nuevos' then
        (select count(distinct owner_id) from clientes c where c.fecha between m.fecha_inicio and m.fecha_fin)
      when m.tipo = 'calificados' then
        (select count(distinct owner_id) from clientes c where c.calificado and c.mes_calificacion is not null
           and to_date(c.mes_calificacion || '-01', 'YYYY-MM-DD') between date_trunc('month', m.fecha_inicio)::date and m.fecha_fin)
      else
        (select count(distinct owner_id) from actividad_log al where al.tipo = m.tipo and al.fecha between m.fecha_inicio and m.fecha_fin)
    end as participantes,
    case
      when m.tipo = 'clientes_nuevos' then
        (select count(*) from clientes c where c.owner_id = auth.uid() and c.fecha between m.fecha_inicio and m.fecha_fin)
      when m.tipo = 'calificados' then
        (select count(*) from clientes c where c.owner_id = auth.uid() and c.calificado and c.mes_calificacion is not null
           and to_date(c.mes_calificacion || '-01', 'YYYY-MM-DD') between date_trunc('month', m.fecha_inicio)::date and m.fecha_fin)
      else
        (select coalesce(sum(al.cantidad), 0) from actividad_log al where al.owner_id = auth.uid() and al.tipo = m.tipo and al.fecha between m.fecha_inicio and m.fecha_fin)
    end as mio
  from misiones_equipo m
  where m.fecha_fin >= current_date and m.fecha_inicio <= current_date and auth.uid() is not null
  order by m.fecha_fin asc;
$$;

grant execute on function misiones_activas_con_progreso() to authenticated;

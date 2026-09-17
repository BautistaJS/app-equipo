-- Encuestas rápidas del admin con resultados en vivo. Los admins crean la
-- pregunta y las opciones; cualquiera vota (y puede cambiar el voto);
-- los resultados se ven agregados (nadie ve qué votó cada uno).
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

create table if not exists encuestas (
  id uuid primary key default gen_random_uuid(),
  pregunta text not null,
  opciones text[] not null,
  created_by uuid not null references profiles(id) on delete cascade,
  created_by_nombre text not null,
  cerrada boolean not null default false,
  created_at timestamptz not null default now()
);

alter table encuestas enable row level security;

drop policy if exists "encuestas: todos leen" on encuestas;
create policy "encuestas: todos leen"
  on encuestas for select
  to authenticated
  using (true);

drop policy if exists "encuestas: admins crean" on encuestas;
create policy "encuestas: admins crean"
  on encuestas for insert
  to authenticated
  with check (exists (select 1 from profiles where id = auth.uid() and is_admin));

drop policy if exists "encuestas: admins cierran" on encuestas;
create policy "encuestas: admins cierran"
  on encuestas for update
  to authenticated
  using (exists (select 1 from profiles where id = auth.uid() and is_admin));

create table if not exists encuesta_votos (
  encuesta_id uuid not null references encuestas(id) on delete cascade,
  owner_id uuid not null references profiles(id) on delete cascade,
  opcion int not null,
  created_at timestamptz not null default now(),
  primary key (encuesta_id, owner_id)
);

alter table encuesta_votos enable row level security;

drop policy if exists "encuesta_votos: cada uno ve el suyo" on encuesta_votos;
create policy "encuesta_votos: cada uno ve el suyo"
  on encuesta_votos for select
  to authenticated
  using (owner_id = auth.uid());

drop policy if exists "encuesta_votos: cada uno vota" on encuesta_votos;
create policy "encuesta_votos: cada uno vota"
  on encuesta_votos for insert
  to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "encuesta_votos: cada uno cambia su voto" on encuesta_votos;
create policy "encuesta_votos: cada uno cambia su voto"
  on encuesta_votos for update
  to authenticated
  using (owner_id = auth.uid());

-- Resultados agregados (nadie ve el voto individual de otro).
create or replace function encuesta_resultados(target_id uuid)
returns table(opcion int, votos int)
language sql
security definer
set search_path = public
as $$
  select opcion, count(*)::int as votos
  from encuesta_votos
  where encuesta_id = target_id
  group by opcion
  order by opcion;
$$;

grant execute on function encuesta_resultados(uuid) to authenticated;

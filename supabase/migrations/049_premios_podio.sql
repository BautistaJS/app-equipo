-- Premios para el top 3 del ranking general de puntos (el podio que se mudó de
-- Equipo a Resumen). Solo 3 filas fijas, una por puesto — el admin las define.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

create table if not exists premios_podio (
  puesto int primary key check (puesto in (1, 2, 3)),
  premio text,
  updated_by uuid references profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table premios_podio enable row level security;

drop policy if exists "premios_podio: todos leen" on premios_podio;
create policy "premios_podio: todos leen"
  on premios_podio for select
  to authenticated
  using (true);

drop policy if exists "premios_podio: admins insertan" on premios_podio;
create policy "premios_podio: admins insertan"
  on premios_podio for insert
  to authenticated
  with check (exists (select 1 from profiles where id = auth.uid() and is_admin));

drop policy if exists "premios_podio: admins actualizan" on premios_podio;
create policy "premios_podio: admins actualizan"
  on premios_podio for update
  to authenticated
  using (exists (select 1 from profiles where id = auth.uid() and is_admin));

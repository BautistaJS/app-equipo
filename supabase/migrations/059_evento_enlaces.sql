-- Enlace de la reunión (Meet/Zoom) de cada llamada del calendario, visible solo
-- para admins y para quienes confirmaron "Voy" (evento_asistencia.confirmado).
-- Va en una tabla aparte porque eventos_calendario la lee todo el equipo.
-- Los que ya votaron "Voy" lo ven automáticamente, sin volver a votar.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

create table if not exists evento_enlaces (
  evento_id uuid primary key references eventos_calendario(id) on delete cascade,
  enlace text not null,
  updated_by uuid references profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table evento_enlaces enable row level security;

drop policy if exists "evento_enlaces: admin o confirmados leen" on evento_enlaces;
create policy "evento_enlaces: admin o confirmados leen" on evento_enlaces for select to authenticated
  using (
    exists (select 1 from profiles where id = auth.uid() and is_admin)
    or exists (
      select 1 from evento_asistencia a
      where a.evento_id = evento_enlaces.evento_id and a.owner_id = auth.uid() and a.confirmado
    )
  );

drop policy if exists "evento_enlaces: admin inserta" on evento_enlaces;
create policy "evento_enlaces: admin inserta" on evento_enlaces for insert to authenticated
  with check (exists (select 1 from profiles where id = auth.uid() and is_admin));

drop policy if exists "evento_enlaces: admin actualiza" on evento_enlaces;
create policy "evento_enlaces: admin actualiza" on evento_enlaces for update to authenticated
  using (exists (select 1 from profiles where id = auth.uid() and is_admin));

drop policy if exists "evento_enlaces: admin borra" on evento_enlaces;
create policy "evento_enlaces: admin borra" on evento_enlaces for delete to authenticated
  using (exists (select 1 from profiles where id = auth.uid() and is_admin));

-- Puntos que un admin le deposita a un miembro desde su perfil, con un mensaje
-- personalizado que le llega como notificación. Cuentan en el ranking del mes
-- (team_puntos_mes) y en el nivel de toda la vida (team_puntos).
--
-- Para no reescribir las dos funciones largas de puntos, se las renombra a
-- *_base y se crean las mismas funciones como envoltorios que suman los puntos
-- extra. (Si en el futuro se vuelve a editar la fórmula, editar team_puntos_base
-- / team_puntos_mes_base, no los envoltorios.)
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

create table if not exists puntos_extra (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references profiles(id) on delete cascade,
  admin_id uuid references profiles(id) on delete set null,
  puntos int not null check (puntos <> 0),
  mensaje text,
  created_at timestamptz not null default now()
);
create index if not exists puntos_extra_member on puntos_extra (member_id);
alter table puntos_extra enable row level security;
-- Sin políticas: solo se toca por las funciones SECURITY DEFINER de abajo.

do $$
begin
  if not exists (select 1 from pg_proc where proname = 'team_puntos_base') then
    alter function team_puntos() rename to team_puntos_base;
  end if;
  if not exists (select 1 from pg_proc where proname = 'team_puntos_mes_base') then
    alter function team_puntos_mes(text) rename to team_puntos_mes_base;
  end if;
end $$;

create or replace function team_puntos()
returns table(
  member_id uuid, nombre text, avatar_url text, calificados int, dias_activos int,
  dias_combo int, invitados int, insignias int, multiplicador numeric, puntos int, bonus int
)
language sql
security definer
set search_path = public
as $$
  select b.member_id, b.nombre, b.avatar_url, b.calificados, b.dias_activos, b.dias_combo,
         b.invitados, b.insignias, b.multiplicador,
         (b.puntos + coalesce(x.p, 0))::int as puntos,
         coalesce(x.p, 0)::int as bonus
  from team_puntos_base() b
  left join (select e.member_id as mid, sum(e.puntos) as p from puntos_extra e group by e.member_id) x
    on x.mid = b.member_id
  order by puntos desc, b.nombre;
$$;

create or replace function team_puntos_mes(target_month text)
returns table(
  member_id uuid, nombre text, avatar_url text, calificados int, clientes_nuevos int,
  dias_activos int, dias_combo int, invitados int, tareas int, aportes_metas int,
  metas_cumplidas int, multiplicador numeric, puntos int
)
language sql
security definer
set search_path = public
as $$
  select b.member_id, b.nombre, b.avatar_url, b.calificados, b.clientes_nuevos, b.dias_activos,
         b.dias_combo, b.invitados, b.tareas, b.aportes_metas, b.metas_cumplidas, b.multiplicador,
         (b.puntos + coalesce(x.p, 0))::int as puntos
  from team_puntos_mes_base(target_month) b
  left join (
    select e.member_id as mid, sum(e.puntos) as p
    from puntos_extra e
    where to_char(e.created_at, 'YYYY-MM') = target_month
    group by e.member_id
  ) x on x.mid = b.member_id
  order by puntos desc, b.nombre;
$$;

grant execute on function team_puntos() to authenticated;
grant execute on function team_puntos_mes(text) to authenticated;

-- Depositar puntos (solo admin). El aviso al miembro (notificación + push con el mensaje)
-- lo manda la app por /api/push/notify (scope "privado"), que ya crea la notificación.
create or replace function dar_puntos(target_id uuid, p_puntos int, p_mensaje text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin boolean;
begin
  select is_admin into v_admin from profiles where id = auth.uid();
  if not coalesce(v_admin, false) then
    raise exception 'Solo un admin puede dar puntos';
  end if;
  if p_puntos = 0 then
    raise exception 'Los puntos no pueden ser 0';
  end if;

  insert into puntos_extra (member_id, admin_id, puntos, mensaje)
  values (target_id, auth.uid(), p_puntos, nullif(trim(p_mensaje), ''));
end;
$$;

grant execute on function dar_puntos(uuid, int, text) to authenticated;

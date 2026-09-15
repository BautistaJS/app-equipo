-- Vista jerárquica de clientes: cada usuario puede ver los clientes de su
-- propia red hacia abajo (a quien invitó, y a quien invitaron sus invitados,
-- etc), pero nunca hacia arriba ni al costado. SECURITY DEFINER porque
-- clientes tiene RLS "solo el dueño" — esta función puentea eso a propósito,
-- solo para la descendencia de quien llama, y no expone la comisión de nadie
-- (eso ya se ve agregado, no por cliente, en Equipo).
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

create or replace function team_clientes()
returns table (
  cliente_id uuid,
  owner_id uuid,
  owner_nombre text,
  depth int,
  nombre text,
  telefono text,
  fecha date,
  fondeo text,
  cuenta text,
  calificado boolean,
  mes_calificacion text
)
language sql
security definer
set search_path = public
as $$
  with recursive downline as (
    select id, nombre, referred_by, 0 as depth
    from profiles
    where id = auth.uid()
    union all
    select p.id, p.nombre, p.referred_by, d.depth + 1
    from profiles p
    join downline d on p.referred_by = d.id
  )
  select
    c.id as cliente_id,
    c.owner_id,
    d.nombre as owner_nombre,
    d.depth,
    c.nombre,
    c.telefono,
    c.fecha,
    c.fondeo,
    c.cuenta,
    c.calificado,
    c.mes_calificacion
  from downline d
  join clientes c on c.owner_id = d.id
  order by d.depth, d.nombre, c.fecha desc nulls last;
$$;

grant execute on function team_clientes() to authenticated;

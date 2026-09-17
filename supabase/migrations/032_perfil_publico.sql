-- Para poder ver el perfil de cualquiera tocando su nombre: el mes en que
-- más clientes calificó, dato que hoy solo se podía leer para uno mismo
-- (clientes tiene RLS "solo el dueño"). El resto de lo que necesita el
-- perfil público (nombre, bio, avatar, portada, insignias, puntos, racha)
-- ya es de lectura abierta para cualquier autenticado.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

create or replace function perfil_mejor_mes(target_id uuid)
returns table(mes text, cantidad int)
language sql
security definer
set search_path = public
as $$
  select mes_calificacion as mes, count(*)::int as cantidad
  from clientes
  where owner_id = target_id and calificado = true and mes_calificacion is not null
  group by mes_calificacion
  order by cantidad desc, mes desc
  limit 1;
$$;

grant execute on function perfil_mejor_mes(uuid) to authenticated;

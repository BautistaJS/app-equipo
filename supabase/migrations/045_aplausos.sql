-- Aplausos entre compañeros: 👏 / 🔥 sobre un festejo del equipo (cliente nuevo, calificado,
-- subida de nivel…) que le llegan como notificación a quien lo logró.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

-- 1) Los eventos del feed ahora saben quién los generó, y hay un tipo nuevo: subida de nivel.
alter table eventos_equipo add column if not exists actor_id uuid references profiles(id) on delete set null;

alter table eventos_equipo drop constraint if exists eventos_equipo_tipo_check;
alter table eventos_equipo add constraint eventos_equipo_tipo_check
  check (tipo in ('cliente_nuevo', 'cliente_calificado', 'racha_record', 'insignia', 'nivel_subida'));

create or replace function log_evento_equipo(p_tipo text, p_titulo text, p_cuerpo text, p_actor_nombre text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;
  if p_tipo not in ('cliente_nuevo', 'cliente_calificado', 'racha_record', 'insignia', 'nivel_subida') then
    raise exception 'Tipo de evento inválido';
  end if;

  insert into eventos_equipo (tipo, titulo, cuerpo, actor_nombre, actor_id)
  values (p_tipo, p_titulo, p_cuerpo, p_actor_nombre, auth.uid());
end;
$$;

grant execute on function log_evento_equipo(text, text, text, text) to authenticated;

-- 2) Notificación de aplauso.
alter table notificaciones drop constraint if exists notificaciones_tipo_check;
alter table notificaciones add constraint notificaciones_tipo_check
  check (tipo in ('cliente_viejo', 'admin', 'inactividad', 'celebracion', 'racha_riesgo', 'seguimiento_cliente', 'resumen_diario', 'aplauso'));

-- Devuelve el nombre de quien aplaude si se envió, o null si no corresponde
-- (a uno mismo, o el mismo aplauso a lo mismo en la última hora).
create or replace function aplaudir(p_destino uuid, p_emoji text, p_contexto text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  yo text;
  ctx text := left(coalesce(p_contexto, ''), 200);
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;
  if p_emoji not in ('👏', '🔥') then
    raise exception 'Emoji inválido';
  end if;
  if p_destino = auth.uid() or not exists (select 1 from profiles where id = p_destino) then
    return null;
  end if;

  select nombre into yo from profiles where id = auth.uid();

  if exists (
    select 1 from notificaciones n
    where n.owner_id = p_destino and n.tipo = 'aplauso' and n.from_nombre = yo
      and n.cuerpo = ctx and n.created_at > now() - interval '1 hour'
  ) then
    return null;
  end if;

  insert into notificaciones (owner_id, tipo, titulo, cuerpo, from_nombre)
  values (p_destino, 'aplauso', p_emoji || ' ' || yo || ' te aplaudió', ctx, yo);

  return yo;
end;
$$;

grant execute on function aplaudir(uuid, text, text) to authenticated;

-- Suscripciones push de una persona puntual (para avisarle del aplauso).
create or replace function get_push_subscriptions_de(p_destino uuid)
returns table (owner_id uuid, endpoint text, p256dh text, auth text)
language sql
security definer
set search_path = public
as $$
  select ps.owner_id, ps.endpoint, ps.p256dh, ps.auth
  from push_subscriptions ps
  where ps.owner_id = p_destino and auth.uid() is not null;
$$;

grant execute on function get_push_subscriptions_de(uuid) to authenticated;

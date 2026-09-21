-- Nuevo tipo de evento del feed del equipo: cliente calificado.
alter table eventos_equipo drop constraint if exists eventos_equipo_tipo_check;
alter table eventos_equipo add constraint eventos_equipo_tipo_check
  check (tipo in ('cliente_nuevo', 'cliente_calificado', 'racha_record', 'insignia'));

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
  if p_tipo not in ('cliente_nuevo', 'cliente_calificado', 'racha_record', 'insignia') then
    raise exception 'Tipo de evento inválido';
  end if;

  insert into eventos_equipo (tipo, titulo, cuerpo, actor_nombre)
  values (p_tipo, p_titulo, p_cuerpo, p_actor_nombre);
end;
$$;

grant execute on function log_evento_equipo(text, text, text, text) to authenticated;

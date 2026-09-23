-- La lista de tareas del equipo cambió (ya no es el embudo de presentaciones/
-- contacto frío/llamada 1 a 1/sesión en vivo/entrada al evento — ahora son las
-- tareas reales que hace la mayoría: contenido, reel, historias, testimonios,
-- seguimiento, estudio, gimnasio). actividad_log.tipo es texto libre (sin
-- constraint, no necesita cambios), pero misiones_equipo.tipo sí tenía un
-- CHECK con la lista vieja — hay que actualizarlo para poder crear misiones
-- con los tipos nuevos.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

alter table misiones_equipo drop constraint if exists misiones_equipo_tipo_check;
alter table misiones_equipo add constraint misiones_equipo_tipo_check
  check (tipo in ('contenido', 'reel', 'historias', 'testimonios', 'seguimiento', 'estudio', 'gimnasio', 'clientes_nuevos', 'calificados'));

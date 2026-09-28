-- Nueva tarea del catálogo: "Enviar presentaciones de negocio". actividad_log.tipo
-- es texto libre (sin constraint), así que solo hace falta actualizar el CHECK de
-- misiones_equipo.tipo para poder usarla ahí también.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

alter table misiones_equipo drop constraint if exists misiones_equipo_tipo_check;
alter table misiones_equipo add constraint misiones_equipo_tipo_check
  check (tipo in ('contenido', 'reel', 'historias', 'testimonios', 'presentaciones', 'seguimiento', 'estudio', 'gimnasio', 'clientes_nuevos', 'calificados'));

-- Orden manual (drag & drop) de las metas de ahorro. Ya cubierto por la
-- política existente "metas: solo el dueño". Pegar y correr en Supabase:
-- Dashboard > SQL Editor > New query.

alter table metas add column if not exists orden int not null default 0;

-- Backfill: usa el orden de creación como orden inicial, por fila (owner).
with numerados as (
  select id, row_number() over (partition by owner_id order by created_at) as n
  from metas
)
update metas set orden = numerados.n
from numerados
where metas.id = numerados.id and metas.orden = 0;

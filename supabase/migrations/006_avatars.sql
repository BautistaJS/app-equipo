-- Foto de perfil: columna en profiles + bucket de Storage para guardar las
-- imágenes. Cada usuario solo puede subir/editar/borrar dentro de su propia
-- carpeta (prefijo = su user id); cualquiera logueado puede verlas, porque
-- los nombres de perfil ya son públicos entre el equipo.
-- Pegar y correr en Supabase: Dashboard > SQL Editor > New query.

alter table profiles add column if not exists avatar_url text;

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

create policy "avatars: cualquiera logueado puede ver"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'avatars');

create policy "avatars: cada uno sube a su propia carpeta"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "avatars: cada uno edita su propia carpeta"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "avatars: cada uno borra su propia carpeta"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
